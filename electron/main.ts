import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

import { initializeServices } from './services';
import fs from 'node:fs';

dotenv.config()

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null
let config: any = null;

function createWindow() {
    win = new BrowserWindow({
        icon: path.join(process.env.VITE_PUBLIC || '', 'electron-vite.svg'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.mjs'),
        },
        transparent: true,
        frame: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        width: 300,
        height: 300,
        resizable: false,
        hasShadow: false,
    })

    win.webContents.on('did-finish-load', () => {
        win?.webContents.send('main-process-message', (new Date).toLocaleString())
    })

    if (VITE_DEV_SERVER_URL) {
        win.loadURL(VITE_DEV_SERVER_URL)
    } else {
        win.loadFile(path.join(RENDERER_DIST, 'index.html'))
    }
}

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
        win = null
    }
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
    }
})

app.whenReady().then(() => {
    createWindow()

    try {
        const configPath = path.join(process.env.APP_ROOT, 'config.json');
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
        const { geminiService, visionService, wakeWordListener } = initializeServices(win, config, accessKey, googleKey);
        wakeWordListener.start();

        ipcMain.on('manual-trigger', async (_event, command: 'NIWA' | 'NIWA_PISI') => {
            console.log(`Manual Trigger: ${command}`);
            if (command === 'NIWA') {
                win?.webContents.send('niwa-state', 'LISTENING');
                if (!geminiService.ws || geminiService.ws.readyState !== 1) {
                    geminiService.connect();
                }
                wakeWordListener.setAudioCallback((frame) => {
                    geminiService.sendAudio(frame);
                });
            } else if (command === 'NIWA_PISI') {
                try {
                    win?.webContents.send('niwa-state', 'THINKING');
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
        });
    } else {
        console.error('Missing API Keys or window not available')
    }
});
