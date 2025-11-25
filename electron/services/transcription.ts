import { GoogleGenerativeAI } from '@google/generative-ai';
import { PvRecorder } from '@picovoice/pvrecorder-node';

export class TranscriptionService {
    private apiKey: string;
    private genAI: GoogleGenerativeAI;
    private recorder: PvRecorder | null = null;
    private isRecording = false;
    private audioChunks: Int16Array[] = [];
    private onTranscriptionComplete: (text: string) => void;
    private onError: (error: string) => void;

    constructor(
        apiKey: string,
        onTranscriptionComplete: (text: string) => void,
        onError: (error: string) => void
    ) {
        this.apiKey = apiKey;
        this.genAI = new GoogleGenerativeAI(apiKey);
        this.onTranscriptionComplete = onTranscriptionComplete;
        this.onError = onError;
    }

    public async startRecording(): Promise<void> {
        if (this.isRecording) {
            console.log('Already recording');
            return;
        }

        try {
            this.audioChunks = [];
            // Use 512 frame length for recording
            this.recorder = new PvRecorder(512);
            this.recorder.start();
            this.isRecording = true;

            console.log('Transcription recording started');
            this.recordLoop();
        } catch (error: any) {
            console.error('Failed to start transcription recording:', error);
            this.onError(error.message || 'Failed to start recording');
        }
    }

    public async stopRecording(): Promise<void> {
        if (!this.isRecording) {
            console.log('Not recording');
            return;
        }

        this.isRecording = false;

        if (this.recorder) {
            this.recorder.stop();
            this.recorder.release();
            this.recorder = null;
        }

        console.log('Transcription recording stopped, processing audio...');
        await this.processAudio();
    }

    private async recordLoop(): Promise<void> {
        while (this.isRecording && this.recorder) {
            try {
                const frame = await this.recorder.read();
                this.audioChunks.push(frame);
            } catch (error) {
                console.error('Error in transcription recording loop:', error);
                this.isRecording = false;
            }
        }
    }

    private async processAudio(): Promise<void> {
        if (this.audioChunks.length === 0) {
            this.onError('No audio data recorded');
            return;
        }

        try {
            // Combine all audio chunks into a single buffer
            const totalLength = this.audioChunks.reduce((sum, chunk) => sum + chunk.length, 0);
            const combinedAudio = new Int16Array(totalLength);
            let offset = 0;
            for (const chunk of this.audioChunks) {
                combinedAudio.set(chunk, offset);
                offset += chunk.length;
            }

            // Convert Int16Array to WAV format
            const wavBuffer = this.int16ArrayToWav(combinedAudio, 16000);

            // Upload audio to Gemini File API
            console.log('Uploading audio to Gemini File API...');
            const uploadResult = await this.uploadAudioFile(wavBuffer);

            if (!uploadResult) {
                this.onError('Failed to upload audio file');
                return;
            }

            // Use Gemini to transcribe
            console.log('Transcribing audio...');
            const model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

            const result = await model.generateContent([
                {
                    fileData: {
                        mimeType: 'audio/wav',
                        fileUri: uploadResult.uri
                    }
                },
                { text: 'Transcribe the audio. Return only the transcribed text without any additional commentary.' }
            ]);

            const response = await result.response;
            const text = response.text();

            console.log('Transcription result:', text);
            this.onTranscriptionComplete(text);
        } catch (error: any) {
            console.error('Error processing audio:', error);
            this.onError(error.message || 'Failed to process audio');
        }
    }

    private int16ArrayToWav(samples: Int16Array, sampleRate: number): Buffer {
        const buffer = Buffer.alloc(44 + samples.length * 2);

        // WAV header
        buffer.write('RIFF', 0);
        buffer.writeUInt32LE(36 + samples.length * 2, 4);
        buffer.write('WAVE', 8);
        buffer.write('fmt ', 12);
        buffer.writeUInt32LE(16, 16); // fmt chunk size
        buffer.writeUInt16LE(1, 20); // audio format (1 = PCM)
        buffer.writeUInt16LE(1, 22); // number of channels
        buffer.writeUInt32LE(sampleRate, 24); // sample rate
        buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
        buffer.writeUInt16LE(2, 32); // block align
        buffer.writeUInt16LE(16, 34); // bits per sample
        buffer.write('data', 36);
        buffer.writeUInt32LE(samples.length * 2, 40);

        // Write audio data
        for (let i = 0; i < samples.length; i++) {
            buffer.writeInt16LE(samples[i], 44 + i * 2);
        }

        return buffer;
    }

    private async uploadAudioFile(wavBuffer: Buffer): Promise<{ uri: string } | null> {
        try {
            // Use the File API to upload
            const { GoogleAIFileManager } = await import('@google/generative-ai/server');
            const fileManager = new GoogleAIFileManager(this.apiKey);

            // Write to temporary file
            const fs = await import('fs/promises');
            const path = await import('path');
            const os = await import('os');

            const tempDir = os.tmpdir();
            const tempFile = path.join(tempDir, `transcription_${Date.now()}.wav`);

            await fs.writeFile(tempFile, wavBuffer);

            const uploadResponse = await fileManager.uploadFile(tempFile, {
                mimeType: 'audio/wav',
                displayName: 'Transcription Audio'
            });

            // Clean up temp file
            await fs.unlink(tempFile);

            return { uri: uploadResponse.file.uri };
        } catch (error) {
            console.error('Error uploading audio file:', error);
            return null;
        }
    }

    public isCurrentlyRecording(): boolean {
        return this.isRecording;
    }

    public stop(): void {
        this.isRecording = false;
        if (this.recorder) {
            try {
                this.recorder.stop();
                this.recorder.release();
            } catch (e) {
                console.error('Error stopping transcription recorder:', e);
            }
            this.recorder = null;
        }
        this.audioChunks = [];
    }
}
