import React, { useEffect, useState } from 'react';

interface VoiceInputPillProps {
  state: 'idle' | 'recording' | 'copied';
  transcribedText?: string;
  onDismiss?: () => void;
  audioLevel?: number; // 0-1 for waveform animation
}

export const VoiceInputPill: React.FC<VoiceInputPillProps> = ({
  state,
  transcribedText,
  onDismiss,
  audioLevel = 0.5,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [autoDismissTimeout, setAutoDismissTimeout] = useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Fade in when state changes
    setIsVisible(true);

    // Auto-dismiss for copied state
    if (state === 'copied') {
      const timeout = setTimeout(() => {
        handleDismiss();
      }, 2500);
      setAutoDismissTimeout(timeout);

      return () => {
        if (timeout) clearTimeout(timeout);
      };
    }

    return () => {
      if (autoDismissTimeout) clearTimeout(autoDismissTimeout);
    };
  }, [state]);

  const handleDismiss = () => {
    setIsVisible(false);
    if (autoDismissTimeout) {
      clearTimeout(autoDismissTimeout);
      setAutoDismissTimeout(null);
    }
    setTimeout(() => {
      onDismiss?.();
    }, 200);
  };

  // Generate waveform bars with audio level
  const generateWaveformBars = () => {
    const bars = [];
    const barCount = 5;

    for (let i = 0; i < barCount; i++) {
      const baseHeight = 4 + Math.random() * 12;
      const animatedHeight = baseHeight + (audioLevel * 16 * Math.sin(Date.now() / 200 + i));
      const delay = i * 0.1;

      bars.push(
        <div
          key={i}
          className="waveform-bar bg-white/90 rounded-full"
          style={{
            width: '3px',
            height: `${Math.max(4, animatedHeight)}px`,
            animationDelay: `${delay}s`,
          }}
        />
      );
    }
    return bars;
  };

  // Idle state - small, subtle, almost invisible
  if (state === 'idle') {
    return (
      <div
        className={`fixed bottom-[60px] left-1/2 -translate-x-1/2 z-[9999] transition-all duration-300 ease-out ${
          isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
        }`}
      >
        <div className="px-6 py-2 bg-gray-800/30 backdrop-blur-sm border border-gray-600/40 rounded-full shadow-lg hover:bg-gray-800/40 transition-all cursor-pointer">
          <div className="w-8 h-3 flex items-center justify-center">
            <div className="w-2 h-2 bg-gray-500/50 rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Recording state - expanded with waveform
  if (state === 'recording') {
    return (
      <div
        className={`fixed bottom-[60px] left-1/2 -translate-x-1/2 z-[9999] transition-all duration-300 ease-out ${
          isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
        }`}
      >
        <div className="relative px-6 py-3 bg-purple-600 backdrop-blur-sm rounded-full shadow-2xl border border-purple-400/30">
          {/* Glow effect */}
          <div className="absolute inset-0 bg-purple-500/40 rounded-full blur-xl animate-pulse-glow" />

          {/* Content */}
          <div className="relative flex items-center gap-3">
            {/* Recording indicator */}
            <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse-recording shadow-lg shadow-red-500/50" />

            {/* Waveform visualization */}
            <div className="flex items-center gap-1 h-6">
              {generateWaveformBars()}
            </div>

            {/* Recording text */}
            <span className="text-white text-sm font-medium ml-1">Listening...</span>
          </div>
        </div>

        <style>{`
          @keyframes pulse-glow {
            0%, 100% {
              opacity: 0.4;
            }
            50% {
              opacity: 0.6;
            }
          }

          @keyframes pulse-recording {
            0%, 100% {
              opacity: 1;
              transform: scale(1);
            }
            50% {
              opacity: 0.7;
              transform: scale(1.1);
            }
          }

          @keyframes waveform-dance {
            0%, 100% {
              transform: scaleY(0.5);
            }
            50% {
              transform: scaleY(1.5);
            }
          }

          .animate-pulse-glow {
            animation: pulse-glow 2s ease-in-out infinite;
          }

          .animate-pulse-recording {
            animation: pulse-recording 1.5s ease-in-out infinite;
          }

          .waveform-bar {
            animation: waveform-dance 0.8s ease-in-out infinite;
          }
        `}</style>
      </div>
    );
  }

  // Copied state - success message with dismiss
  if (state === 'copied') {
    return (
      <div
        className={`fixed bottom-[60px] left-1/2 -translate-x-1/2 z-[9999] transition-all duration-300 ease-out ${
          isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
        }`}
      >
        <div className="relative px-5 py-3 bg-green-600 backdrop-blur-sm rounded-full shadow-2xl border border-green-400/30">
          {/* Subtle glow */}
          <div className="absolute inset-0 bg-green-500/30 rounded-full blur-lg" />

          {/* Content */}
          <div className="relative flex items-center gap-3">
            {/* Checkmark icon */}
            <div className="flex items-center justify-center w-5 h-5 bg-white/20 rounded-full">
              <svg
                className="w-3.5 h-3.5 text-white animate-check-pop"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path d="M5 13l4 4L19 7" />
              </svg>
            </div>

            {/* Success text */}
            <span className="text-white text-sm font-medium">Copied</span>

            {/* Transcribed text preview (if available) */}
            {transcribedText && transcribedText.length > 0 && (
              <span className="text-white/70 text-xs max-w-[200px] truncate">
                "{transcribedText}"
              </span>
            )}

            {/* Dismiss button */}
            <button
              onClick={handleDismiss}
              className="ml-2 flex items-center justify-center w-5 h-5 hover:bg-white/20 rounded-full transition-colors"
              aria-label="Dismiss"
            >
              <svg
                className="w-3 h-3 text-white/80"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <style>{`
          @keyframes check-pop {
            0% {
              transform: scale(0);
              opacity: 0;
            }
            50% {
              transform: scale(1.2);
            }
            100% {
              transform: scale(1);
              opacity: 1;
            }
          }

          .animate-check-pop {
            animation: check-pop 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
          }
        `}</style>
      </div>
    );
  }

  return null;
};

export default VoiceInputPill;
