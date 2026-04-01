"use client";

import { useMemo } from "react";

interface ControlBarProps {
  elapsedSeconds: number;
  isMuted: boolean;
  isAudioMuted: boolean;
  onToggleMic: () => void;
  onToggleAudioMute: () => void;
  onEndChat: () => void;
  fftData?: number[];     // Output audio FFT (assistant speaking)
  micFftData?: number[];  // Mic input FFT (user speaking)
}

const BAR_COUNT = 32;
const BAR_IDLE_H = 10;
const BAR_MAX_H = 36;

export function ControlBar({
  elapsedSeconds,
  isMuted,
  isAudioMuted,
  onToggleMic,
  onToggleAudioMute,
  onEndChat,
  fftData,
  micFftData,
}: ControlBarProps) {
  const formatTime = (seconds: number) => {
    const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
    const s = String(seconds % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  };

  // Use mic FFT when user is speaking, output FFT when assistant is speaking
  const activeFft = (micFftData && micFftData.some((v) => v > 0.01))
    ? micFftData
    : fftData;

  // Map FFT bins to bar heights
  const barHeights = useMemo(() => {
    if (!activeFft || activeFft.length === 0) {
      return Array(BAR_COUNT).fill(BAR_IDLE_H);
    }
    const step = Math.max(1, Math.floor(activeFft.length / BAR_COUNT));
    return Array.from({ length: BAR_COUNT }, (_, i) => {
      const val = activeFft[i * step] ?? 0;
      return Math.max(BAR_IDLE_H, val * BAR_MAX_H);
    });
  }, [activeFft]);

  return (
    <div
      className="inline-flex items-center gap-3 sm:gap-5 rounded-full px-4 sm:px-6 py-3 sm:py-4 animate-control-bar-in max-w-[calc(100vw-32px)]"
      style={{
        background: "var(--ctrl-bg)",
        border: "1px solid var(--ctrl-border)",
        boxShadow: "0 2px 24px var(--ctrl-shadow)",
        backdropFilter: "blur(12px)",
      }}
    >
      {/* Timer — hidden on small screens */}
      <span className="hidden sm:inline text-xs font-mono tabular-nums min-w-[60px] font-medium tracking-wider" style={{ color: "var(--timer-color)" }}>
        {formatTime(elapsedSeconds)}
      </span>

      {/* Equalizer bars */}
      <div className="flex items-center justify-center gap-[3px] h-10 min-w-[60px] sm:min-w-[200px] max-w-[350px] flex-1 overflow-hidden">
        {barHeights.map((h, i) => (
          <div
            key={i}
            className="w-[3px] rounded-sm transition-[height] duration-75"
            style={{
              height: `${h}px`,
              background: "var(--eq-bar)",
            }}
          />
        ))}
      </div>

      {/* Mic button */}
      <button
        onClick={onToggleMic}
        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center flex-shrink-0 icon-btn${isMuted ? " active" : ""}`}
        aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {isMuted ? (
            <>
              <line x1="1" y1="1" x2="23" y2="23" />
              <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
              <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2c0 .76-.12 1.5-.34 2.18" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </>
          ) : (
            <>
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </>
          )}
        </svg>
      </button>

      {/* Volume / mute output audio */}
      <button
        onClick={onToggleAudioMute}
        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center flex-shrink-0 icon-btn${isAudioMuted ? " active" : ""}`}
        aria-label={isAudioMuted ? "Unmute audio" : "Mute audio"}
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {isAudioMuted ? (
            <>
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </>
          ) : (
            <>
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </>
          )}
        </svg>
      </button>

      {/* End Call button */}
      <button
        onClick={onEndChat}
        className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center bg-red-500/20 text-red-400 hover:bg-red-500/30 hover:text-red-300 transition-all duration-200 flex-shrink-0"
        aria-label="End call"
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
      </button>
    </div>
  );
}
