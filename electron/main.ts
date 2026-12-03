import { app, BrowserWindow, ipcMain, globalShortcut, clipboard, Tray, Menu, nativeImage, screen } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

import { initializeServices } from './services';
import fs from 'node:fs';

// Get __dirname equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get __dirname equivalent for ES modules in Electron
// In production (packaged), use app.getAppPath()
// In development, use the directory of the compiled JS file
const getAppRoot = () => {
    if (app.isPackaged) {
        return app.getAppPath();
    }
    // In development, go up from dist-electron to the project root
    return path.resolve(__dirname, '..');
};

const APP_ROOT = getAppRoot();
process.env.APP_ROOT = APP_ROOT;

// Determine if we're in production (packaged) or development
const isPackaged = app.isPackaged;

// In production, resources are in process.resourcesPath
// In development, they're in the project root
const resourcesPath = isPackaged
    ? process.resourcesPath
    : APP_ROOT;

// Load .env from the correct location
const envPath = isPackaged
    ? path.join(resourcesPath, '.env')
    : path.join(APP_ROOT, '.env');

console.log('App root:', APP_ROOT);
console.log('Resources path:', resourcesPath);
console.log('Env path:', envPath);
console.log('Is packaged:', isPackaged);

dotenv.config({ path: envPath })

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(APP_ROOT, 'public') : RENDERER_DIST

// Get preload script path - in packaged app it's in the asar, in dev it's in dist-electron
const getPreloadPath = () => {
    if (isPackaged) {
        return path.join(APP_ROOT, 'dist-electron', 'preload.mjs');
    }
    return path.join(APP_ROOT, 'dist-electron', 'preload.mjs');
};

let win: BrowserWindow | null
let settingsWin: BrowserWindow | null = null
let tray: Tray | null = null
let config: any = null;
let geminiService: any = null;
let wakeWordListener: any = null;
let transcriptionService: any = null;
let manualTriggerListener: any = null;

// Settings state
let appSettings = {
    selectedMicrophone: -1, // -1 means default
    transcriptionHotkey: 'Control+Shift+Space',
    wakeWordEnabled: true
};

function createWindow() {
    const preloadPath = getPreloadPath();
    console.log('Preload path:', preloadPath);

    // Get primary display dimensions for full-screen transparent overlay
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

    win = new BrowserWindow({
        icon: path.join(process.env.VITE_PUBLIC || '', 'electron-vite.svg'),
        webPreferences: {
            preload: preloadPath,
        },
        transparent: true,
        frame: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        width: screenWidth,
        height: screenHeight,
        x: 0,
        y: 0,
        resizable: false,
        hasShadow: false,
        focusable: false, // Allow clicking through to apps below
    })

    // Make window click-through by default (transparent areas pass clicks through)
    win.setIgnoreMouseEvents(true, { forward: true });

    win.webContents.on('did-finish-load', () => {
        win?.webContents.send('main-process-message', (new Date).toLocaleString())
    })

    if (VITE_DEV_SERVER_URL) {
        win.loadURL(VITE_DEV_SERVER_URL)
    } else {
        win.loadFile(path.join(RENDERER_DIST, 'index.html'))
    }
}

// Create settings window
function createSettingsWindow() {
    if (settingsWin) {
        settingsWin.focus();
        return;
    }

    const preloadPath = getPreloadPath();

    settingsWin = new BrowserWindow({
        width: 500,
        height: 650,
        resizable: false,
        frame: true, // Use frame for settings window
        transparent: false,
        backgroundColor: '#1a1a1a',
        webPreferences: {
            preload: preloadPath,
        },
        show: false,
        skipTaskbar: false,
        title: 'Niwa Settings',
    });

    // Load the settings page
    if (VITE_DEV_SERVER_URL) {
        settingsWin.loadURL(`${VITE_DEV_SERVER_URL}#settings`);
    } else {
        settingsWin.loadFile(path.join(RENDERER_DIST, 'index.html'), { hash: 'settings' });
    }

    settingsWin.once('ready-to-show', () => {
        settingsWin?.show();
    });

    settingsWin.on('closed', () => {
        settingsWin = null;
    });
}

// Cleanup function to properly release resources
function cleanup() {
    console.log('Cleaning up resources...');

    // Destroy system tray
    if (tray) {
        try {
            tray.destroy();
            console.log('System tray destroyed');
        } catch (error: any) {
            console.error('Error destroying tray:', error.message);
        }
        tray = null;
    }

    // Remove IPC listeners to prevent memory leaks
    if (manualTriggerListener) {
        try {
            ipcMain.removeListener('manual-trigger', manualTriggerListener);
            console.log('IPC listeners removed');
        } catch (error: any) {
            console.error('Error removing IPC listeners:', error.message);
        }
        manualTriggerListener = null;
    }

    // Stop wake word listener
    if (wakeWordListener) {
        try {
            wakeWordListener.stop();
            console.log('Wake word listener stopped');
        } catch (error: any) {
            console.error('Error stopping wake word listener:', error.message);
        }
        wakeWordListener = null;
    }

    // Disconnect Gemini service
    if (geminiService) {
        try {
            geminiService.disconnect();
            console.log('Gemini service disconnected');
        } catch (error: any) {
            console.error('Error disconnecting Gemini service:', error.message);
        }
        geminiService = null;
    }

    // Stop transcription service
    if (transcriptionService) {
        try {
            transcriptionService.stop();
            console.log('Transcription service stopped');
        } catch (error: any) {
            console.error('Error stopping transcription service:', error.message);
        }
        transcriptionService = null;
    }

    // Unregister global shortcuts
    try {
        globalShortcut.unregisterAll();
        console.log('Global shortcuts unregistered');
    } catch (error: any) {
        console.error('Error unregistering shortcuts:', error.message);
    }

    console.log('Cleanup completed');
}

app.on('before-quit', (event) => {
    console.log('Application is about to quit');
    cleanup();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        cleanup();
        app.quit();
        win = null;
    }
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
    }
})

// Helper function to register transcription hotkey
function registerTranscriptionHotkey(hotkey: string) {
    const registered = globalShortcut.register(hotkey, async () => {
        console.log(`${hotkey} pressed - Toggle transcription`);

        if (!win || win.isDestroyed()) {
            console.warn('Window is destroyed, ignoring hotkey');
            return;
        }

        if (transcriptionService && transcriptionService.isCurrentlyRecording()) {
            console.log('Stopping transcription recording...');
            win.webContents.send('pill-state', 'recording');
            await transcriptionService.stopRecording();
        } else if (transcriptionService) {
            console.log('Starting transcription recording...');
            win.webContents.send('pill-state', 'recording');
            await transcriptionService.startRecording();
        }
    });

    if (!registered) {
        console.error(`Failed to register ${hotkey} shortcut - it may be in use by another application`);
    } else {
        console.log(`${hotkey} shortcut registered successfully`);
    }
    return registered;
}

app.whenReady().then(() => {
    createWindow()

    // IPC Handler: Get available audio input devices
    ipcMain.handle('get-audio-devices', async () => {
        try {
            const { PvRecorder } = await import('@picovoice/pvrecorder-node');
            const devices = PvRecorder.getAvailableDevices();
            return devices.map((name: string, index: number) => ({ index, name }));
        } catch (error: any) {
            console.error('Failed to get audio devices:', error);
            return [];
        }
    });

    // IPC Handler: Get current settings
    ipcMain.handle('get-settings', () => {
        return appSettings;
    });

    // IPC Handler: Update settings
    ipcMain.handle('update-settings', async (_event, newSettings: Partial<typeof appSettings>) => {
        const oldHotkey = appSettings.transcriptionHotkey;
        appSettings = { ...appSettings, ...newSettings };

        // Re-register hotkey if changed
        if (newSettings.transcriptionHotkey && newSettings.transcriptionHotkey !== oldHotkey) {
            globalShortcut.unregister(oldHotkey);
            registerTranscriptionHotkey(appSettings.transcriptionHotkey);
        }

        return appSettings;
    });

    // IPC Handler: Test transcription with text input
    ipcMain.handle('test-transcription', async (_event, text: string) => {
        clipboard.writeText(text);
        if (win && !win.isDestroyed()) {
            win.webContents.send('transcription-result', { text, copied: true });
            win.webContents.send('pill-state', 'copied');
        }
        return { success: true, text };
    });

    // IPC Handler: Open settings window
    ipcMain.on('open-settings', () => {
        createSettingsWindow();
    });

    // IPC Handler: Close settings window
    ipcMain.on('close-settings', () => {
        if (settingsWin) {
            settingsWin.close();
        }
    });

    try {
        // Load config from resources in production, or project root in development
        const configPath = isPackaged
            ? path.join(resourcesPath, 'config.json')
            : path.join(APP_ROOT, 'config.json');
        console.log('Loading config from:', configPath);
        const configFile = fs.readFileSync(configPath, 'utf-8');
        config = JSON.parse(configFile);
    } catch (error: any) {
        if (win) {
            win.webContents.on('did-finish-load', () => {
                win?.webContents.send('api-error', {
                    message: 'Failed to load config.json',
                    details: error.message
                });
            });
        }
        return;
    }

    const accessKey = process.env.VITE_PICOVOICE_ACCESS_KEY
    const googleKey = process.env.VITE_GOOGLE_API_KEY

    if (!accessKey || !googleKey) {
        console.error('❌ Missing API Keys in .env file!')
        console.error('Missing:', [
            !accessKey && 'VITE_PICOVOICE_ACCESS_KEY',
            !googleKey && 'VITE_GOOGLE_API_KEY'
        ].filter(Boolean).join(', '))
        console.error('Please create a .env file based on .env.example')

        if (win) {
            win.webContents.on('did-finish-load', () => {
                win?.webContents.send('api-error', {
                    message: 'Missing API Keys',
                    details: 'Please configure VITE_PICOVOICE_ACCESS_KEY and VITE_GOOGLE_API_KEY in .env file'
                })
            })
        }
        return
    }

    if (accessKey && googleKey && win) {
        const services = initializeServices(win, config, accessKey, googleKey);
        geminiService = services.geminiService;
        wakeWordListener = services.wakeWordListener;
        transcriptionService = services.transcriptionService;
        wakeWordListener.start();

        // Register global shortcut for transcription
        registerTranscriptionHotkey(appSettings.transcriptionHotkey);

        // Register settings shortcut (Ctrl+,)
        const settingsShortcut = globalShortcut.register('Control+,', () => {
            createSettingsWindow();
        });
        if (settingsShortcut) {
            console.log('Ctrl+, shortcut registered for settings');
        }

        // Store listener reference for cleanup
        manualTriggerListener = async (_event: any, command: 'NIWA' | 'NIWA_PISI') => {
            console.log(`Manual Trigger: ${command}`);

            // Check if window is still valid
            if (!win || win.isDestroyed()) {
                console.warn('Window is destroyed, ignoring manual trigger');
                return;
            }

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
                    const { visionService } = services;
                    const coords = await visionService.analyzeScreenAndFindInput();
                    if (coords) {
                        console.log('Found coordinates:', coords);
                        const { mouse, Point } = await import('@nut-tree-fork/nut-js');
                        await mouse.setPosition(new Point(coords.x, coords.y));
                        await mouse.leftClick();

                        // Check window again after async operations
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
        };

        ipcMain.on('manual-trigger', manualTriggerListener);

        // Create system tray
        createSystemTray();
    } else {
        console.error('Missing API Keys or window not available')
        // Still create tray for settings access
        createSystemTray();
    }
});

// Create system tray with context menu
function createSystemTray() {
    // Create a simple icon (16x16 purple square)
    const iconPath = path.join(process.env.VITE_PUBLIC || '', 'electron-vite.svg');

    try {
        tray = new Tray(nativeImage.createEmpty());

        const contextMenu = Menu.buildFromTemplate([
            {
                label: 'Open Settings',
                click: () => createSettingsWindow()
            },
            {
                label: 'Start Recording',
                click: () => {
                    if (transcriptionService && win && !win.isDestroyed()) {
                        if (!transcriptionService.isCurrentlyRecording()) {
                            win.webContents.send('pill-state', 'recording');
                            transcriptionService.startRecording();
                        }
                    }
                }
            },
            {
                label: 'Stop Recording',
                click: () => {
                    if (transcriptionService && win && !win.isDestroyed()) {
                        if (transcriptionService.isCurrentlyRecording()) {
                            transcriptionService.stopRecording();
                        }
                    }
                }
            },
            { type: 'separator' },
            {
                label: 'Quit',
                click: () => {
                    cleanup();
                    app.quit();
                }
            }
        ]);

        tray.setToolTip('Niwa Voice Agent');
        tray.setContextMenu(contextMenu);

        // Double-click to open settings
        tray.on('double-click', () => {
            createSettingsWindow();
        });

        console.log('System tray created');
    } catch (error: any) {
        console.error('Failed to create system tray:', error.message);
    }
}
