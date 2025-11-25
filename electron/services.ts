import path from 'node:path';
import { WakeWordListener } from './services/wakeWord';
import { GeminiLiveService } from './services/gemini';
import { VisionService } from './services/vision';
import { BrowserWindow } from 'electron';

export function initializeServices(win: BrowserWindow, config: any, accessKey: string, googleKey: string) {
    const geminiService = new GeminiLiveService(googleKey, config.gemini.model, (audioData) => {
        if (win) {
            win.webContents.send('play-audio', audioData);
            win.webContents.send('niwa-state', 'SPEAKING');
        }
    }, (text) => {
        console.log('Gemini Text:', text);
    }, (error) => {
        if (win) {
            win.webContents.send('api-error', {
                message: 'Gemini Service Error',
                details: error.message
            });
        }
    });

    const visionService = new VisionService(googleKey, config.vision.model);

    const keywordPaths = [
        path.join(process.env.APP_ROOT, 'keywords', 'niwa_windows.ppn'),
        path.join(process.env.APP_ROOT, 'keywords', 'niwa-pisi_windows.ppn')
    ];

    const wakeWordListener = new WakeWordListener(accessKey, keywordPaths, config.picovoice.sensitivities, async (index) => {
        if (win) {
            const command = index === 0 ? 'NIWA' : 'NIWA_PISI';
            console.log(`Wake Word Detected: ${command}`);

            if (command === 'NIWA') {
                win.webContents.send('niwa-state', 'LISTENING');
                if (!geminiService.ws || geminiService.ws.readyState !== 1) {
                    geminiService.connect();
                }
                wakeWordListener.setAudioCallback((frame) => {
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
                        win?.webContents.send('niwa-state', 'LISTENING');
                    }
                } catch (error: any) {
                    if (win) {
                        win.webContents.send('api-error', {
                            message: 'Vision Service Error',
                            details: error.message
                        });
                    }
                }
            }
        }
    }, (error) => {
        if (win) {
            win.webContents.send('api-error', {
                message: 'Wake Word Error',
                details: error.message
            });
        }
    });

    return { geminiService, visionService, wakeWordListener };
}
