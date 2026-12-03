/// <reference types="vite/client" />

type IPCChannels = {
    'api-error': { message: string; details: string }
    'niwa-state': 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING'
    'play-audio': ArrayBuffer
    'manual-trigger': 'NIWA' | 'NIWA_PISI'
    'transcription-result': { text: string; copied: boolean }
    'transcription-error': string
    'pill-state': 'idle' | 'recording' | 'copied'
    'start-transcription-shortcut': void
    'main-process-message': string
    'open-settings': void
    'close-settings': void
}

type AudioDevice = {
    index: number
    name: string
}

type AppSettings = {
    selectedMicrophone: number
    transcriptionHotkey: string
    wakeWordEnabled: boolean
}

interface Window {
    ipcRenderer: {
        on<K extends keyof IPCChannels>(
            channel: K,
            listener: (event: Electron.IpcRendererEvent, data: IPCChannels[K]) => void
        ): () => void
        off(channel: string, listener?: (...args: any[]) => void): void
        send<K extends keyof IPCChannels>(channel: K, data: IPCChannels[K]): void
        invoke(channel: 'get-audio-devices'): Promise<AudioDevice[]>
        invoke(channel: 'get-settings'): Promise<AppSettings>
        invoke(channel: 'update-settings', settings: Partial<AppSettings>): Promise<AppSettings>
        invoke(channel: 'test-transcription', text: string): Promise<{ success: boolean; text: string }>
        invoke(channel: string, ...args: any[]): Promise<any>
    }
}
