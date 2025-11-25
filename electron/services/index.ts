import { BrowserWindow, clipboard } from 'electron';
import { GeminiLiveService } from './gemini';
import { VisionService } from './vision';
import { WakeWordListener } from './wakeWord';
import { TranscriptionService } from './transcription';

export interface ServicesConfig {
    gemini?: {
        model?: string;
    };
    vision?: {
        model?: string;
    };
}

export interface InitializedServices {
    geminiService: GeminiLiveService;
    visionService: VisionService;
    wakeWordListener: WakeWordListener;
    transcriptionService: TranscriptionService;
}

export function initializeServices(
    win: BrowserWindow,
    config: ServicesConfig | null,
    picovoiceKey: string,
    googleKey: string
): InitializedServices {
    // Get model name from config or use default
    const geminiModel = config?.gemini?.model || 'gemini-2.0-flash-exp';

    // Initialize Gemini Live Service
    const geminiService = new GeminiLiveService(
        googleKey,
        geminiModel,
        (audioData) => {
            if (!win.isDestroyed()) {
                win.webContents.send('play-audio', audioData);
            }
        },
        (text) => {
            console.log('Gemini response:', text);
        },
        (error) => {
            console.error('Gemini error:', error);
            if (!win.isDestroyed()) {
                win.webContents.send('api-error', {
                    message: 'Gemini Service Error',
                    details: error.message
                });
            }
        }
    );

    // Initialize Vision Service
    const visionService = new VisionService(googleKey, config);

    // Initialize Wake Word Listener
    const wakeWordListener = new WakeWordListener(picovoiceKey, (keywordIndex) => {
        if (win.isDestroyed()) return;

        if (keywordIndex === 0) {
            // NIWA - Chat mode
            console.log('Wake word detected: NIWA (Chat)');
            win.webContents.send('niwa-state', 'LISTENING');

            if (!geminiService.isConnected()) {
                geminiService.connect();
            }

            wakeWordListener.setAudioCallback((frame) => {
                geminiService.sendAudio(frame);
            });
        } else if (keywordIndex === 1) {
            // NIWA PISI - Vision mode
            console.log('Wake word detected: NIWA PISI (Vision)');
            win.webContents.send('niwa-state', 'THINKING');

            visionService.analyzeScreenAndFindInput().then(async (coords) => {
                if (coords && !win.isDestroyed()) {
                    console.log('Found coordinates:', coords);
                    try {
                        const { mouse, Point } = await import('@nut-tree-fork/nut-js');
                        await mouse.setPosition(new Point(coords.x, coords.y));
                        await mouse.leftClick();
                        win.webContents.send('niwa-state', 'IDLE');
                    } catch (error) {
                        console.error('Failed to click:', error);
                        win.webContents.send('niwa-state', 'IDLE');
                    }
                }
            }).catch((error) => {
                if (!win.isDestroyed()) {
                    win.webContents.send('api-error', {
                        message: 'Vision Service Error',
                        details: error.message
                    });
                    win.webContents.send('niwa-state', 'IDLE');
                }
            });
        }
    });

    // Initialize Transcription Service
    const transcriptionService = new TranscriptionService(
        googleKey,
        (text) => {
            console.log('Transcription complete:', text);
            clipboard.writeText(text);
            if (!win.isDestroyed()) {
                win.webContents.send('transcription-result', { text, copied: true });
                win.webContents.send('pill-state', 'copied');
            }
        },
        (error) => {
            console.error('Transcription error:', error);
            if (!win.isDestroyed()) {
                win.webContents.send('transcription-error', error);
                win.webContents.send('pill-state', 'idle');
            }
        }
    );

    return { geminiService, visionService, wakeWordListener, transcriptionService };
}

export { GeminiLiveService, VisionService, WakeWordListener, TranscriptionService };
