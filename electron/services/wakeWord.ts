import { Porcupine } from '@picovoice/porcupine-node';
import { PvRecorder } from '@picovoice/pvrecorder-node';

export class WakeWordListener {
    private porcupine: Porcupine | null = null;
    private recorder: PvRecorder | null = null;
    private isListening = false;
    private accessKey: string;
    private keywordPaths: string[];
    private onWakeWord: (keywordIndex: number) => void;
    private onError: (error: Error) => void;
    private sensitivities: number[];
    private onAudioData: ((frame: Int16Array) => void) | null = null;

    constructor(accessKey: string, keywordPaths: string[], sensitivities: number[], onWakeWord: (keywordIndex: number) => void, onError: (error: Error) => void) {
        this.accessKey = accessKey;
        this.keywordPaths = keywordPaths;
        this.sensitivities = sensitivities;
        this.onWakeWord = onWakeWord;
        this.onError = onError;
    }

    public setAudioCallback(callback: (frame: Int16Array) => void) {
        this.onAudioData = callback;
    }

    public start() {
        try {
            this.porcupine = new Porcupine(
                this.accessKey,
                this.keywordPaths,
                this.sensitivities
            );

            this.recorder = new PvRecorder(this.porcupine.frameLength);
            this.recorder.start();
            this.isListening = true;

            console.log(`Wake Word Listener started. Listening for: ${this.keywordPaths.map(p => p.split(/[\\/]/).pop()).join(', ')}`);
            this.loop();
        } catch (error: any) {
            const errorMessage = `Failed to start Wake Word Listener: ${error.message}`;
            console.error(errorMessage);
            this.onError(new Error(errorMessage));
        }
    }

    public stop() {
        this.isListening = false;

        // Clear audio callback to prevent memory leaks
        this.onAudioData = null;

        // Stop and release recorder
        if (this.recorder) {
            try {
                this.recorder.stop();
                this.recorder.release();
            } catch (error: any) {
                console.error('Error releasing recorder:', error.message);
            }
            this.recorder = null;
        }

        // Release porcupine
        if (this.porcupine) {
            try {
                this.porcupine.release();
            } catch (error: any) {
                console.error('Error releasing porcupine:', error.message);
            }
            this.porcupine = null;
        }

        console.log('Wake word listener stopped and resources released');
    }

    private async loop() {
        while (this.isListening && this.recorder && this.porcupine) {
            try {
                const frame = await this.recorder.read();

                if (this.onAudioData) {
                    this.onAudioData(frame);
                }

                if (!this.onAudioData) {
                    const keywordIndex = this.porcupine.process(frame);
                    if (keywordIndex >= 0) {
                        this.onWakeWord(keywordIndex);
                    }
                }
            } catch (error: any) {
                const errorMessage = `Error in Wake Word loop: ${error.message}`;
                console.error(errorMessage);
                this.onError(new Error(errorMessage));
                this.isListening = false;
            }
        }
    }
}
