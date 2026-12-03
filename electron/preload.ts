import { ipcRenderer, contextBridge } from 'electron'

// IPC Channel Whitelist - Security measure to prevent unauthorized IPC communication
const ALLOWED_CHANNELS = {
    send: ['manual-trigger', 'start-transcription', 'open-settings', 'close-settings'],
    invoke: ['get-audio-devices', 'get-settings', 'update-settings', 'test-transcription'],
    receive: ['niwa-state', 'play-audio', 'api-error', 'transcription-result', 'transcription-error', 'pill-state', 'main-process-message']
} as const

// Validate if channel is allowed for sending
function isValidSendChannel(channel: string): boolean {
    return ALLOWED_CHANNELS.send.includes(channel as any)
}

// Validate if channel is allowed for invoking
function isValidInvokeChannel(channel: string): boolean {
    return ALLOWED_CHANNELS.invoke.includes(channel as any)
}

// Validate if channel is allowed for receiving
function isValidReceiveChannel(channel: string): boolean {
    return ALLOWED_CHANNELS.receive.includes(channel as any)
}

contextBridge.exposeInMainWorld('ipcRenderer', {
    on(channel: string, listener: (event: Electron.IpcRendererEvent, ...args: any[]) => void) {
        if (!isValidReceiveChannel(channel)) {
            console.warn(`Attempted to listen on unauthorized channel: ${channel}`)
            return () => {} // Return no-op cleanup function
        }
        const subscription = (event: Electron.IpcRendererEvent, ...args: any[]) => listener(event, ...args)
        ipcRenderer.on(channel, subscription)
        return () => {
            ipcRenderer.removeListener(channel, subscription)
        }
    },
    off(channel: string, ...args: any[]) {
        if (!isValidReceiveChannel(channel)) {
            console.warn(`Attempted to remove listener from unauthorized channel: ${channel}`)
            return
        }
        const [listener] = args
        ipcRenderer.off(channel, listener)
    },
    send(channel: string, ...args: any[]) {
        if (!isValidSendChannel(channel)) {
            console.warn(`Attempted to send to unauthorized channel: ${channel}`)
            return
        }
        ipcRenderer.send(channel, ...args)
    },
    invoke(channel: string, ...args: any[]) {
        if (!isValidInvokeChannel(channel)) {
            console.warn(`Attempted to invoke unauthorized channel: ${channel}`)
            return Promise.reject(new Error(`Unauthorized channel: ${channel}`))
        }
        return ipcRenderer.invoke(channel, ...args)
    },
})
