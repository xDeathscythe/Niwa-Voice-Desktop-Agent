import React, { useEffect, useState, useRef } from 'react';

interface VoiceInputPillProps {
  state: 'idle' | 'recording' | 'copied';
  transcribedText?: string;
  onDismiss?: () => void;
}

export const VoiceInputPill: React.FC<VoiceInputPillProps> = ({
  state,
  transcribedText,
  onDismiss,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [autoDismissTimeout, setAutoDismissTimeout] = useState<NodeJS.Timeout | null>(null);
  const [waveformHeights, setWaveformHeights] = useState<number[]>([0.3, 0.5, 0.8, 0.6, 0.4]);
  const animationRef = useRef<number | null>(null);

  // Animate waveform
  useEffect(() => {
    if (state === 'recording') {
      const animate = () => {
        setWaveformHeights(prev =>
          prev.map(() => 0.2 + Math.random() * 0.8)
        );
        animationRef.current = requestAnimationFrame(() => {
          setTimeout(animate, 150);
        });
      };
      animate();

      return () => {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
      };
    }
  }, [state]);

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

  // Idle state - not shown (handled in App.tsx)
  if (state === 'idle') {
    return null;
  }

  // Recording state - Wispr Flow style minimal bubble
  if (state === 'recording') {
    return (
      <div
        style={{
          position: 'fixed',
          bottom: '60px',
          left: '50%',
          transform: `translateX(-50%) ${isVisible ? 'translateY(0)' : 'translateY(16px)'}`,
          opacity: isVisible ? 1 : 0,
          transition: 'all 0.3s ease-out',
          zIndex: 9999,
        }}
      >
        {/* Main pill container */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            background: 'linear-gradient(to right, #7c3aed, #9333ea)',
            borderRadius: '9999px',
            boxShadow: '0 10px 25px rgba(147, 51, 234, 0.3)',
          }}
        >
          {/* Microphone icon */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              position: 'relative',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(255,255,255,0.2)',
                borderRadius: '50%',
                animation: 'pulse 2s infinite',
              }}
            />
            <svg
              style={{ width: '16px', height: '16px', color: 'white', position: 'relative', zIndex: 1 }}
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
              <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
            </svg>
          </div>

          {/* Waveform bars */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '3px', height: '20px' }}>
            {waveformHeights.map((height, i) => (
              <div
                key={i}
                style={{
                  width: '3px',
                  height: `${height * 20}px`,
                  background: 'rgba(255,255,255,0.9)',
                  borderRadius: '9999px',
                  transition: 'height 0.15s ease',
                }}
              />
            ))}
          </div>

          {/* Status text */}
          <span style={{ color: 'rgba(255,255,255,0.9)', fontSize: '14px', fontWeight: 500, paddingLeft: '4px' }}>
            Recording
          </span>
        </div>

        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 0.6; transform: scale(1); }
            50% { opacity: 0.3; transform: scale(1.1); }
          }
        `}</style>
      </div>
    );
  }

  // Copied state - Success bubble
  if (state === 'copied') {
    return (
      <div
        style={{
          position: 'fixed',
          bottom: '60px',
          left: '50%',
          transform: `translateX(-50%) ${isVisible ? 'translateY(0)' : 'translateY(16px)'}`,
          opacity: isVisible ? 1 : 0,
          transition: 'all 0.3s ease-out',
          zIndex: 9999,
        }}
      >
        {/* Main pill container */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            background: 'linear-gradient(to right, #10b981, #22c55e)',
            borderRadius: '9999px',
            boxShadow: '0 10px 25px rgba(34, 197, 94, 0.3)',
          }}
        >
          {/* Checkmark icon */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              background: 'rgba(255,255,255,0.2)',
              borderRadius: '50%',
            }}
          >
            <svg
              style={{ width: '16px', height: '16px', color: 'white' }}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="3"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          </div>

          {/* Success text */}
          <span style={{ color: 'rgba(255,255,255,0.9)', fontSize: '14px', fontWeight: 500 }}>
            Copied!
          </span>

          {/* Preview of transcribed text */}
          {transcribedText && transcribedText.length > 0 && (
            <span
              style={{
                color: 'rgba(255,255,255,0.7)',
                fontSize: '12px',
                maxWidth: '150px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                borderLeft: '1px solid rgba(255,255,255,0.2)',
                paddingLeft: '8px',
                marginLeft: '4px',
              }}
            >
              {transcribedText}
            </span>
          )}
        </div>
      </div>
    );
  }

  return null;
};

export default VoiceInputPill;
