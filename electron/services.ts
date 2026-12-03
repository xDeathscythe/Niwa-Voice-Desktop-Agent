import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app } from 'electron';
import { WakeWordListener } from './services/wakeWord';
import { GeminiLiveService } from './services/gemini';
import { VisionService } from './services/vision';
import { TranscriptionService } from './services/transcription';
import { BrowserWindow, clipboard } from 'electron';

// Get __dirname equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get the correct path for resources (keywords, etc.)
const getResourcesPath = () => {
    if (app.isPackaged) {
        return process.resourcesPath;
    }
    // In development, go up from dist-electron to project root
    return path.resolve(__dirname, '..');
};

export function initializeServices(win: BrowserWindow, config: any, accessKey: string, googleKey: string) {
    const resourcesPath = getResourcesPath();
    console.log('Services resources path:', resourcesPath);
    // Gemini service callbacks
    const onAudioOutput = (audioData: Buffer) => {
        if (win && !win.isDestroyed()) {
            win.webContents.send('play-audio', audioData);
            win.webContents.send('niwa-state', 'SPEAKING');
        }
    };

    const onTextOutput = (text: string) => {
        console.log('Gemini Text:', text);
    };

    const onGeminiError = (error: Error) => {
        if (win && !win.isDestroyed()) {
            win.webContents.send('api-error', {
                message: 'Gemini Service Error',
                details: error.message
            });
        }
    };

    const geminiService = new GeminiLiveService(
        googleKey,
        config.gemini.model,
        onAudioOutput,
        onTextOutput,
        onGeminiError
    );

    const visionService = new VisionService(googleKey, config.vision.model);

    const keywordPaths = [
        path.join(resourcesPath, 'keywords', 'niwa_windows.ppn'),
        path.join(resourcesPath, 'keywords', 'niwa-pisi_windows.ppn')
    ];
    console.log('Keyword paths:', keywordPaths);

    // Wake word callbacks
    const onWakeWord = async (index: number) => {
        if (win && !win.isDestroyed()) {
            const command = index === 0 ? 'NIWA' : 'NIWA_PISI';
            console.log(`Wake Word Detected: ${command}`);

            if (command === 'NIWA') {
                win.webContents.send('niwa-state', 'LISTENING');
                if (!geminiService.ws || geminiService.ws.readyState !== 1) {
                    geminiService.connect();
                }
                wakeWordListener.setAudioCallback((frame: Int16Array) => {
                    geminiService.sendAudio(frame);
                });
            } else if (command === 'NIWA_PISI') {
                try {
                    win.webContents.send('niwa-state', 'THINKING');
                    console.log('Analyzing screen...');
                    const coords = await visionService.analyzeScreenAndFindInput();
                    if (coords) {
                        console.log('Found coordinates:', coords);
                        const { mouse, Point } = await import('@nut-tree-fork/nut-js');
                        await mouse.setPosition(new Point(coords.x, coords.y));
                        await mouse.leftClick();
                        if (win && !win.isDestroyed()) {
                            win.webContents.send('niwa-state', 'LISTENING');
                        }
                    }
                } catch (error: any) {
                    if (win && !win.isDestroyed()) {
                        win.webContents.send('api-error', {
                            message: 'Vision Service Error',
                            details: error.message
                        });
                    }
                }
            }
        }
    };

    const onWakeWordError = (error: Error) => {
        if (win && !win.isDestroyed()) {
            win.webContents.send('api-error', {
                message: 'Wake Word Error',
                details: error.message
            });
        }
    };

    const wakeWordListener = new WakeWordListener(
        accessKey,
        keywordPaths,
        config.picovoice.sensitivities,
        onWakeWord,
        onWakeWordError
    );

    // Transcription service for Ctrl+T functionality
    const transcriptionService = new TranscriptionService(
        googleKey,
        async (text: string) => {
            console.log('Transcription complete:', text);
            clipboard.writeText(text);
            if (win && !win.isDestroyed()) {
                win.webContents.send('transcription-result', { text, copied: true });
                win.webContents.send('pill-state', 'copied');
            }

            // Auto-paste using nut-js keyboard simulation
            try {
                const { keyboard, Key } = await import('@nut-tree-fork/nut-js');
                // Small delay to ensure clipboard is ready
                await new Promise(resolve => setTimeout(resolve, 100));
                // Simulate Ctrl+V to paste
                await keyboard.pressKey(Key.LeftControl);
                await keyboard.pressKey(Key.V);
                await keyboard.releaseKey(Key.V);
                await keyboard.releaseKey(Key.LeftControl);
                console.log('Auto-pasted transcribed text');
            } catch (pasteError: any) {
                console.error('Failed to auto-paste:', pasteError.message);
            }
        },
        (error: string) => {
            console.error('Transcription error:', error);
            if (win && !win.isDestroyed()) {
                win.webContents.send('transcription-error', error);
                win.webContents.send('pill-state', 'idle');
            }
        }
    );

    return { geminiService, visionService, wakeWordListener, transcriptionService };
}
