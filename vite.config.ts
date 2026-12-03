import { defineConfig } from 'vite'
import path from 'node:path'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),
        electron({
            main: {
                // Shortcut of `build.lib.entry`.
                entry: 'electron/main.ts',
                vite: {
                    build: {
                        rollupOptions: {
                            // Native modules must be external - they use __dirname internally
                            external: [
                                '@picovoice/porcupine-node',
                                '@picovoice/pvrecorder-node',
                                '@nut-tree-fork/nut-js',
                                '@google/generative-ai',
                                '@google/generative-ai/server',
                                'ws',
                                'bufferutil',
                                'utf-8-validate',
                            ],
                        },
                    },
                },
            },
            preload: {
                // Shortcut of `build.rollupOptions.input`.
                input: path.join(__dirname, 'electron/preload.ts'),
            },
            // Polyfill the Electron and Node.js API for Renderer process.
            // If you want use Node.js in Renderer process, the `nodeIntegration` needs to be enabled in the Main process.
            // See 👉 https://github.com/electron-vite/vite-plugin-electron-renderer
            renderer: {},
        }),
    ],
})
