import WebSocket from 'ws';

export class GeminiLiveService {
    public ws: WebSocket | null = null;
    private apiKey: string;
    private onAudioOutput: (audioData: Buffer) => void;
    private onTextOutput: (text: string) => void;
    private onError: (error: Error) => void;
    private modelName: string;

    constructor(apiKey: string, modelName: string, onAudioOutput: (audioData: Buffer) => void, onTextOutput: (text: string) => void, onError: (error: Error) => void) {
        this.apiKey = apiKey;
        this.modelName = modelName;
        this.onAudioOutput = onAudioOutput;
        this.onTextOutput = onTextOutput;
        this.onError = onError;
    }

    public connect() {
        const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;

        this.ws = new WebSocket(url);

        this.ws.on('open', () => {
            console.log('Connected to Gemini Live');
            this.sendSetup();
        });

        this.ws.on('message', (data: Buffer) => {
            this.handleMessage(data);
        });

        this.ws.on('error', (error) => {
            const errorMessage = `Gemini WebSocket Error: ${error.message}`;
            console.error(errorMessage);
            this.onError(new Error(errorMessage));
        });

        this.ws.on('close', () => {
            console.log('Gemini Live disconnected');
        });
    }

    public sendAudio(pcmData: Int16Array) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        const buffer = Buffer.from(pcmData.buffer);
        const base64Audio = buffer.toString('base64');

        const msg = {
            realtime_input: {
                media_chunks: [
                    {
                        mime_type: "audio/pcm",
                        data: base64Audio
                    }
                ]
            }
        };

        this.ws.send(JSON.stringify(msg));
    }

    private sendSetup() {
        const setupMsg = {
            setup: {
                model: `models/${this.modelName}`,
                generation_config: {
                    response_modalities: ["AUDIO"]
                }
            }
        };
        this.ws?.send(JSON.stringify(setupMsg));
    }

    private handleMessage(data: Buffer) {
        try {
            const response = JSON.parse(data.toString());

            if (response.serverContent?.modelTurn?.parts) {
                for (const part of response.serverContent.modelTurn.parts) {
                    if (part.inlineData) {
                        const audioBuffer = Buffer.from(part.inlineData.data, 'base64');
                        this.onAudioOutput(audioBuffer);
                    }
                }
            }
        } catch (e: any) {
            const errorMessage = `Error parsing Gemini message: ${e.message}`;
            console.error(errorMessage);
            this.onError(new Error(errorMessage));
        }
    }
}
