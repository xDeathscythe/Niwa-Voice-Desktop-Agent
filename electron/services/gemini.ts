import WebSocket from 'ws';

export class GeminiLiveService {
    public ws: WebSocket | null = null;
    private apiKey: string;
    private onAudioOutput: (audioData: Buffer) => void;
    private onTextOutput: (text: string) => void;
    private onError: (error: Error) => void;
    private modelName: string;
    private isConnecting: boolean = false;
    private isDisconnecting: boolean = false;
    private reconnectTimeout: NodeJS.Timeout | null = null;
    private reconnectAttempts: number = 0;
    private maxReconnectAttempts: number = 3;
    private reconnectDelay: number = 2000;

    constructor(apiKey: string, modelName: string, onAudioOutput: (audioData: Buffer) => void, onTextOutput: (text: string) => void, onError: (error: Error) => void) {
        this.apiKey = apiKey;
        this.modelName = modelName;
        this.onAudioOutput = onAudioOutput;
        this.onTextOutput = onTextOutput;
        this.onError = onError;
    }

    public connect() {
        // Prevent multiple simultaneous connection attempts
        if (this.isConnecting) {
            console.log('Connection already in progress, skipping...');
            return;
        }

        // Check if already connected
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            console.log('Already connected to Gemini Live');
            return;
        }

        // Clear any pending reconnect timeout
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }

        this.isConnecting = true;
        const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;

        this.ws = new WebSocket(url);

        this.ws.on('open', () => {
            console.log('Connected to Gemini Live');
            this.isConnecting = false;
            this.reconnectAttempts = 0; // Reset reconnect attempts on successful connection
            this.sendSetup();
        });

        this.ws.on('message', (data: Buffer) => {
            this.handleMessage(data);
        });

        this.ws.on('error', (error) => {
            this.isConnecting = false;
            const errorMessage = `Gemini WebSocket Error: ${error.message}`;
            console.error(errorMessage);
            this.onError(new Error(errorMessage));
        });

        this.ws.on('close', (code, reason) => {
            this.isConnecting = false;
            console.log(`Gemini Live disconnected (code: ${code}, reason: ${reason.toString()})`);

            // Only attempt reconnect if not manually disconnecting
            if (!this.isDisconnecting && this.reconnectAttempts < this.maxReconnectAttempts) {
                this.reconnectAttempts++;
                console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
                this.reconnectTimeout = setTimeout(() => {
                    this.connect();
                }, this.reconnectDelay);
            } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
                console.error('Max reconnection attempts reached');
                this.onError(new Error('Failed to reconnect to Gemini Live after multiple attempts'));
            }
        });
    }

    public disconnect() {
        this.isDisconnecting = true;

        // Clear any pending reconnect timeout
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }

        // Close WebSocket connection
        if (this.ws) {
            // Remove all listeners to prevent memory leaks
            this.ws.removeAllListeners();

            // Close connection if open or connecting
            if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
                this.ws.close(1000, 'Client disconnecting');
            }

            this.ws = null;
        }

        this.isConnecting = false;
        this.reconnectAttempts = 0;
        console.log('Gemini Live service disconnected');
    }

    // Reset disconnect flag to allow reconnection
    public resetDisconnectFlag() {
        this.isDisconnecting = false;
    }

    // Check if WebSocket is connected
    public isConnected(): boolean {
        return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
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
