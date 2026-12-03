import React, { useState, useEffect, useCallback } from 'react';

interface SettingsPanelProps {
  onClose?: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ onClose }) => {
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    selectedMicrophone: -1,
    transcriptionHotkey: 'Control+Shift+Space',
    wakeWordEnabled: true,
  });
  const [testInput, setTestInput] = useState('');
  const [isRecordingHotkey, setIsRecordingHotkey] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load devices and settings on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const [devices, currentSettings] = await Promise.all([
          window.ipcRenderer.invoke('get-audio-devices'),
          window.ipcRenderer.invoke('get-settings'),
        ]);
        setAudioDevices(devices);
        setSettings(currentSettings);
      } catch (error) {
        console.error('Failed to load settings:', error);
        setStatusMessage({ type: 'error', text: 'Failed to load settings' });
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  // Handle microphone selection
  const handleMicrophoneChange = async (index: number) => {
    try {
      const updated = await window.ipcRenderer.invoke('update-settings', {
        selectedMicrophone: index,
      });
      setSettings(updated);
      setStatusMessage({ type: 'success', text: 'Microphone updated' });
      setTimeout(() => setStatusMessage(null), 2000);
    } catch (error) {
      setStatusMessage({ type: 'error', text: 'Failed to update microphone' });
    }
  };

  // Handle hotkey recording
  const handleHotkeyRecord = useCallback((e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const modifiers: string[] = [];
    if (e.ctrlKey) modifiers.push('Control');
    if (e.altKey) modifiers.push('Alt');
    if (e.shiftKey) modifiers.push('Shift');
    if (e.metaKey) modifiers.push('Meta');

    // Don't accept just modifier keys
    const key = e.key;
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) {
      return;
    }

    // Format the key properly
    const formattedKey = key.length === 1 ? key.toUpperCase() : key;
    const hotkey = [...modifiers, formattedKey].join('+');

    updateHotkey(hotkey);
    setIsRecordingHotkey(false);
  }, []);

  useEffect(() => {
    if (isRecordingHotkey) {
      window.addEventListener('keydown', handleHotkeyRecord);
      return () => window.removeEventListener('keydown', handleHotkeyRecord);
    }
  }, [isRecordingHotkey, handleHotkeyRecord]);

  const updateHotkey = async (hotkey: string) => {
    try {
      const updated = await window.ipcRenderer.invoke('update-settings', {
        transcriptionHotkey: hotkey,
      });
      setSettings(updated);
      setStatusMessage({ type: 'success', text: 'Hotkey updated' });
      setTimeout(() => setStatusMessage(null), 2000);
    } catch (error) {
      setStatusMessage({ type: 'error', text: 'Failed to update hotkey' });
    }
  };

  // Handle wake word toggle
  const handleWakeWordToggle = async () => {
    try {
      const updated = await window.ipcRenderer.invoke('update-settings', {
        wakeWordEnabled: !settings.wakeWordEnabled,
      });
      setSettings(updated);
      setStatusMessage({ type: 'success', text: 'Wake word setting updated' });
      setTimeout(() => setStatusMessage(null), 2000);
    } catch (error) {
      setStatusMessage({ type: 'error', text: 'Failed to update wake word setting' });
    }
  };

  // Handle test input
  const handleTestSubmit = async () => {
    if (!testInput.trim()) return;

    try {
      await window.ipcRenderer.invoke('test-transcription', testInput);
      setStatusMessage({ type: 'success', text: 'Text copied to clipboard!' });
      setTestInput('');
      setTimeout(() => setStatusMessage(null), 2000);
    } catch (error) {
      setStatusMessage({ type: 'error', text: 'Failed to process test input' });
    }
  };

  const handleClose = () => {
    window.ipcRenderer.send('close-settings', undefined as any);
    onClose?.();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-[#1a1a1a]">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-purple-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#1a1a1a] text-white font-sans">
      {/* Header with drag region */}
      <div
        className="flex items-center justify-between px-4 py-3 bg-[#242424] border-b border-[#333] select-none"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span className="text-sm">Back</span>
          </button>
        </div>
        <span className="text-sm text-gray-400">Niwa Voice Agent</span>
        <button
          onClick={handleClose}
          className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#333] transition-colors"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="p-6 space-y-6">
        <h1 className="text-2xl font-semibold">Settings</h1>

        {/* Status Message */}
        {statusMessage && (
          <div
            className={`px-4 py-2 rounded-lg text-sm ${
              statusMessage.type === 'success'
                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                : 'bg-red-500/20 text-red-400 border border-red-500/30'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Microphone Selection */}
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wide">Audio Input</h2>
          <div className="bg-[#242424] rounded-xl p-4 border border-[#333]">
            <label className="block text-sm text-gray-300 mb-2">Microphone</label>
            <select
              value={settings.selectedMicrophone}
              onChange={(e) => handleMicrophoneChange(Number(e.target.value))}
              className="w-full bg-[#1a1a1a] border border-[#444] rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors cursor-pointer"
            >
              <option value={-1}>Default System Microphone</option>
              {audioDevices.map((device) => (
                <option key={device.index} value={device.index}>
                  {device.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Hotkey Configuration */}
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wide">Keyboard Shortcuts</h2>
          <div className="bg-[#242424] rounded-xl p-4 border border-[#333]">
            <label className="block text-sm text-gray-300 mb-2">Transcription Hotkey</label>
            <div className="flex gap-3">
              <div
                onClick={() => setIsRecordingHotkey(true)}
                className={`flex-1 bg-[#1a1a1a] border rounded-lg px-3 py-2.5 text-sm cursor-pointer transition-all ${
                  isRecordingHotkey
                    ? 'border-purple-500 ring-2 ring-purple-500/30'
                    : 'border-[#444] hover:border-[#555]'
                }`}
              >
                {isRecordingHotkey ? (
                  <span className="text-purple-400 animate-pulse">Press any key combination...</span>
                ) : (
                  <span className="text-white font-mono">{settings.transcriptionHotkey}</span>
                )}
              </div>
              {isRecordingHotkey && (
                <button
                  onClick={() => setIsRecordingHotkey(false)}
                  className="px-4 py-2 bg-[#333] hover:bg-[#444] rounded-lg text-sm transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-2">Click to record a new hotkey combination</p>
          </div>
        </div>

        {/* Wake Word Toggle */}
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wide">Wake Word</h2>
          <div className="bg-[#242424] rounded-xl p-4 border border-[#333]">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm text-white">Enable Wake Word Detection</label>
                <p className="text-xs text-gray-500 mt-1">Say "Niwa" to activate voice commands</p>
              </div>
              <button
                onClick={handleWakeWordToggle}
                className={`relative w-12 h-6 rounded-full transition-colors ${
                  settings.wakeWordEnabled ? 'bg-purple-500' : 'bg-[#444]'
                }`}
              >
                <span
                  className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
                    settings.wakeWordEnabled ? 'left-7' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Test Input */}
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wide">Test Input</h2>
          <div className="bg-[#242424] rounded-xl p-4 border border-[#333]">
            <label className="block text-sm text-gray-300 mb-2">Test Transcription Output</label>
            <div className="flex gap-3">
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleTestSubmit()}
                placeholder="Type text to test clipboard copy..."
                className="flex-1 bg-[#1a1a1a] border border-[#444] rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
              />
              <button
                onClick={handleTestSubmit}
                disabled={!testInput.trim()}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-[#333] disabled:text-gray-500 rounded-lg text-sm font-medium transition-colors"
              >
                Test
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-2">This will copy the text to clipboard and show the pill notification</p>
          </div>
        </div>

        {/* App Info */}
        <div className="pt-4 border-t border-[#333]">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Niwa Voice Agent v1.0.0</span>
            <span>Press {settings.transcriptionHotkey} to transcribe</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;
