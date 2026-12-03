import React, { useState, useEffect, useRef } from 'react'
import { VoiceInputPill } from './components/VoiceInputPill'
import { SettingsPanel } from './components/SettingsPanel'

type AppState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING'
type PillState = 'idle' | 'recording' | 'copied'

function App() {
    // Check if we're on the settings route
    const isSettingsPage = window.location.hash === '#settings'

    if (isSettingsPage) {
        return <SettingsPanel />
    }
    const [state, setState] = useState<AppState>('IDLE')
    const [error, setError] = useState<{message: string, details: string} | null>(null)
    const [pillState, setPillState] = useState<PillState>('idle')
    const [transcribedText, setTranscribedText] = useState<string>('')
    const audioContextRef = useRef<AudioContext | null>(null)

    useEffect(() => {
        // Initialize AudioContext once
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
        }

        // Listen for API errors
        const removeErrorListener = window.ipcRenderer.on('api-error', (_event, errorData) => {
            console.error('API Error:', errorData)
            setError(errorData)
        })

        // Listen for state updates from Main process
        const removeStateListener = window.ipcRenderer.on('niwa-state', (_event, newState) => {
            console.log('New State:', newState)
            setState(newState)
        })

        // Listen for pill state changes (transcription)
        const removePillStateListener = window.ipcRenderer.on('pill-state', (_event, newPillState) => {
            console.log('Pill state:', newPillState)
            setPillState(newPillState)
        })

        // Listen for transcription results
        const removeTranscriptionListener = window.ipcRenderer.on('transcription-result', (_event, result) => {
            console.log('Transcription result:', result)
            setTranscribedText(result.text)
            setPillState('copied')
        })

        // Listen for audio playback
        const removeAudioListener = window.ipcRenderer.on('play-audio', async (_event, buffer) => {
            try {
                const audioContext = audioContextRef.current
                if (!audioContext) {
                    console.error('AudioContext not initialized')
                    return
                }

                // PCM is raw audio data, must manually create AudioBuffer
                const pcmData = new Int16Array(buffer)
                const floatData = new Float32Array(pcmData.length)
                for (let i = 0; i < pcmData.length; i++) {
                    floatData[i] = pcmData[i] / 32768.0 // Convert 16-bit to float
                }
                const audioBuffer = audioContext.createBuffer(1, floatData.length, 24000)
                audioBuffer.getChannelData(0).set(floatData)

                const source = audioContext.createBufferSource()
                source.buffer = audioBuffer
                source.connect(audioContext.destination)
                source.start()
            } catch (e) {
                console.error('Error playing audio:', e)
            }
        })

        return () => {
            removeErrorListener()
            removeStateListener()
            removePillStateListener()
            removeTranscriptionListener()
            removeAudioListener()
            if (audioContextRef.current) {
                audioContextRef.current.close()
                audioContextRef.current = null
            }
        }
    }, [])

    // Handle pill dismiss
    const handlePillDismiss = () => {
        setPillState('idle')
        setTranscribedText('')
    }

    // Visuals for different states
    const getColor = () => {
        switch (state) {
            case 'LISTENING': return 'bg-red-500'
            case 'THINKING': return 'bg-yellow-500'
            case 'SPEAKING': return 'bg-green-500'
            default: return 'bg-blue-500' // IDLE
        }
    }

    const handleManualTrigger = (command: 'NIWA' | 'NIWA_PISI') => {
        window.ipcRenderer.send('manual-trigger', command)
    }

    // Show error message if API keys are missing
    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-screen w-screen bg-gradient-to-br from-red-900/80 to-red-600/80 backdrop-blur-sm overflow-hidden p-6">
                <div className="bg-black/60 backdrop-blur-md rounded-2xl p-6 border-2 border-red-500 shadow-2xl max-w-md">
                    <div className="text-red-400 text-4xl mb-4 text-center">⚠️</div>
                    <h2 className="text-white text-xl font-bold mb-3 text-center">{error.message}</h2>
                    <p className="text-gray-300 text-sm mb-4 text-center leading-relaxed">{error.details}</p>
                    <div className="text-xs text-gray-400 text-center">
                        <p>See README.md for setup instructions</p>
                    </div>
                </div>
            </div>
        )
    }

    // Main NIWA UI only shows when not IDLE
    return (
        <>
            {/* VoiceInputPill - Only visible when recording or showing copied state */}
            {pillState !== 'idle' && (
                <VoiceInputPill
                    state={pillState}
                    transcribedText={transcribedText}
                    onDismiss={handlePillDismiss}
                />
            )}

            {/* Main NIWA UI - Only visible when not IDLE */}
            {state !== 'IDLE' && (
                <div className="flex flex-col items-center justify-center h-screen w-screen bg-transparent overflow-hidden group">
                    <div className="relative flex items-center justify-center w-32 h-32 mb-4">
                        <div className={`absolute w-full h-full ${getColor()}/30 rounded-full animate-ping`}></div>
                        <div className={`relative w-24 h-24 bg-black/80 text-white rounded-full flex items-center justify-center border-2 border-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.5)] backdrop-blur-md transition-colors duration-300`}>
                            <span className="text-xl font-bold tracking-wider">NIWA</span>
                        </div>
                    </div>

                    {/* Manual Triggers - Visible on Hover */}
                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        <button
                            onClick={() => handleManualTrigger('NIWA')}
                            className="px-3 py-1 bg-blue-600 text-white text-xs rounded-full hover:bg-blue-500 shadow-lg"
                        >
                            Chat
                        </button>
                        <button
                            onClick={() => handleManualTrigger('NIWA_PISI')}
                            className="px-3 py-1 bg-purple-600 text-white text-xs rounded-full hover:bg-purple-500 shadow-lg"
                        >
                            Vision
                        </button>
                    </div>
                </div>
            )}
        </>
    )
}

export default App
