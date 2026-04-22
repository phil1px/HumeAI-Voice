"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { VoiceCommandsInfo } from "./VoiceCommandsInfo";

interface CaptionsProps {
  isThinking?: boolean;
  onStop?: () => void;
  onClose: () => void;
  onSelectSuggestion?: (text: string) => void;
  /** When true, EVI handles voice input — mic button controls EVI mute instead of browser SpeechRecognition */
  voiceMode?: boolean;
  /** Explicitly unmute EVI mic (start listening) */
  onUnmuteEVIMic?: () => void;
  /** Explicitly mute EVI mic (stop listening) */
  onMuteEVIMic?: () => void;
  /** EVI mic FFT data for waveform visualization (used when voiceMode is true) */
  micFftData?: number[];
  /** When true, ClintOS is playing TTS audio — pause SpeechRecognition to prevent feedback loop */
  isAudioPlaying?: boolean;
  /** Toggle the memory graph window */
  onToggleMemoryGraph?: () => void;
  /** Whether memory graph is currently open (for active state) */
  memoryGraphOpen?: boolean;
  /** Context-aware suggestions to rotate through as animated placeholder text */
  suggestions?: string[];
}

/**
 * Composer bar — persistent input row that sits at the bottom of the active chat layout.
 * The transcript has been extracted to TranscriptArea above this component.
 */
export function Captions({ isThinking, onStop, onClose, onSelectSuggestion, voiceMode, onUnmuteEVIMic, onMuteEVIMic, micFftData, isAudioPlaying, onToggleMemoryGraph, memoryGraphOpen, suggestions }: CaptionsProps) {
  const [inputValue, setInputValue] = useState("");

  // Rotating placeholder suggestion
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [placeholderVisible, setPlaceholderVisible] = useState(true);

  useEffect(() => {
    if (!suggestions || suggestions.length <= 1) return;
    const cycle = setInterval(() => {
      setPlaceholderVisible(false);
      setTimeout(() => {
        setPlaceholderIndex((i) => (i + 1) % suggestions.length);
        setPlaceholderVisible(true);
      }, 400);
    }, 3500);
    return () => clearInterval(cycle);
  }, [suggestions]);

  // Reset index when suggestions change (new conversation context)
  useEffect(() => {
    setPlaceholderIndex(0);
    setPlaceholderVisible(true);
  }, [suggestions]);

  // Mic is either off or on (continuous listening)
  const [micOn, setMicOn] = useState(false);
  const [borderActive, setBorderActive] = useState(false);
  const prevMicOnRef = useRef(false);
  const [analyserReady, setAnalyserReady] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveformRafRef = useRef<number>(0);
  const pendingTranscriptRef = useRef("");
  // Track whether mic is intentionally on so onend can restart
  const micOnRef = useRef(false);
  // Track audio playback state in a ref so callbacks have current value without stale closures
  const isAudioPlayingRef = useRef(false);

  // Recognition state machine:
  //   "idle"      — recognizer not running (mic toggled off)
  //   "active"    — listening for user speech
  //   "suspended" — paused during TTS playback, will auto-resume when audio ends
  const recognitionStateRef = useRef<"idle" | "active" | "suspended">("idle");
  // Prevents onend restart storms (rapid fire start/stop cycles)
  const isRestartingRef = useRef(false);

  // Keep refs in sync
  useEffect(() => { micOnRef.current = micOn; }, [micOn]);
  useEffect(() => { isAudioPlayingRef.current = isAudioPlaying ?? false; }, [isAudioPlaying]);

  // Track whether the border was triggered by mic (not text input)
  const borderFromMicRef = useRef(false);
  const prevIsThinkingRef = useRef(false);

  // Mic turns on → start looping border animation
  useEffect(() => {
    if (micOn && !prevMicOnRef.current) {
      setBorderActive(true);
      borderFromMicRef.current = true;
    }
    prevMicOnRef.current = micOn;
  }, [micOn]);

  // isThinking falling edge → stop animation (only if mic triggered it)
  useEffect(() => {
    if (!isThinking && prevIsThinkingRef.current && borderFromMicRef.current) {
      setBorderActive(false);
      borderFromMicRef.current = false;
    }
    prevIsThinkingRef.current = isThinking ?? false;
  }, [isThinking]);

  // Store latest micFftData in a ref so the animation loop can read it
  const micFftRef = useRef<number[]>([]);
  useEffect(() => {
    micFftRef.current = micFftData ?? [];
  }, [micFftData]);

  // Waveform drawing
  useEffect(() => {
    if (!micOn) {
      cancelAnimationFrame(waveformRafRef.current);
      return;
    }
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const analyser = analyserRef.current;

    // Use time-domain (oscilloscope) data so ALL bars react to speech,
    // not just the low-frequency bins that frequency data would show.
    const localDataArray = analyser ? new Uint8Array(analyser.fftSize) : null;
    const BAR_W = 3;
    const GAP = 2;
    const H = canvas.height;

    const draw = () => {
      const displayWidth = canvas.clientWidth;
      if (canvas.width !== displayWidth) canvas.width = displayWidth;

      const totalWidth = canvas.width;
      const BAR_COUNT = Math.floor(totalWidth / (BAR_W + GAP));

      ctx.clearRect(0, 0, totalWidth, H);

      const eviFft = micFftRef.current;
      const hasLocalData = !!(analyser && localDataArray);
      const hasEVIData = !hasLocalData && voiceMode && eviFft.length > 0;

      if (hasLocalData) {
        analyser.getByteTimeDomainData(localDataArray!);
      }

      const step = hasEVIData
        ? Math.max(1, Math.floor(eviFft.length / BAR_COUNT))
        : hasLocalData
        ? Math.max(1, Math.floor(localDataArray!.length / BAR_COUNT))
        : 1;

      for (let i = 0; i < BAR_COUNT; i++) {
        let val = 0;
        if (hasEVIData) {
          val = eviFft[i * step] ?? 0;
        } else if (hasLocalData) {
          // Time-domain: 128 = silence, deviation = amplitude
          val = Math.abs((localDataArray![i * step] ?? 128) - 128) / 128;
        }
        // Idle: subtle flat bars; active: taller bars
        const idleH = 3;
        const barH = val > 0.01 ? Math.max(idleH, val * H) : idleH;
        const x = i * (BAR_W + GAP);
        const y = (H - barH) / 2;
        const opacity = val > 0.01 ? 0.3 + val * 0.7 : 0.18;
        ctx.fillStyle = `rgba(96, 165, 250, ${opacity})`;
        ctx.fillRect(x, y, BAR_W, barH);
      }
      waveformRafRef.current = requestAnimationFrame(draw);
    };
    waveformRafRef.current = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(waveformRafRef.current);
    // micFftData intentionally excluded: draw loop reads it via micFftRef (always current).
    // Including it would restart the RAF every time EVI sends new data (every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micOn, voiceMode]);

  // Start mic stream for waveform visualization (non-EVI mode)
  const startMicStream = useCallback(async () => {
    if (micStreamRef.current) {
      setAnalyserReady(true);
      return;
    }
    try {
      // Create AudioContext synchronously before any awaits so it is created
      // in the user-gesture context (required on iOS Safari to start un-suspended).
      const audioCtx = new AudioContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (audioCtx.state === "suspended") await audioCtx.resume();
      micStreamRef.current = stream;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      setAnalyserReady(true);
    } catch {
      // Mic permission denied — waveform won't show
    }
  }, []);

  const stopMicStream = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    analyserRef.current = null;
    setAnalyserReady(false);
    cancelAnimationFrame(waveformRafRef.current);
  }, []);

  // Start continuous speech recognition
  const startRecognition = useCallback(() => {
    const SR = (window as unknown as Record<string, unknown>).SpeechRecognition ??
               (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SR) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SR as any)();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      // Double-gate: reject results while TTS is playing or recognition is suspended.
      if (isAudioPlayingRef.current || recognitionStateRef.current !== "active") return;

      const results = event.results as ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
      let finalTranscript = "";
      let interimTranscript = "";
      for (let i = event.resultIndex; i < results.length; i++) {
        const r = results[i];
        if (r.isFinal) {
          finalTranscript += r[0].transcript;
        } else {
          interimTranscript += r[0].transcript;
        }
      }

      if (finalTranscript.trim() && onSelectSuggestion) {
        onSelectSuggestion(finalTranscript.trim());
        setInputValue("");
        pendingTranscriptRef.current = "";
      } else if (interimTranscript) {
        pendingTranscriptRef.current = interimTranscript;
        setInputValue(interimTranscript);
      }
    };

    recognition.onend = () => {
      if (isRestartingRef.current) return;
      if (micOnRef.current && recognitionStateRef.current === "active") {
        isRestartingRef.current = true;
        try {
          recognition.start();
        } catch { /* already starting */ }
        setTimeout(() => { isRestartingRef.current = false; }, 200);
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      console.warn("[Mic] SpeechRecognition error:", event.error);
      isRestartingRef.current = false;
      // Terminal / infrastructure errors — set state to idle so onend doesn't restart the loop
      const noRetry = ["not-allowed", "service-not-allowed", "network", "aborted"];
      if (noRetry.includes(event.error)) {
        recognitionStateRef.current = "idle";
      } else if (micOnRef.current && recognitionStateRef.current === "active") {
        try { recognition.start(); } catch { /* already restarting */ }
      }
    };

    recognitionStateRef.current = "active";
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (err) {
      console.error("[Mic] Failed to start SpeechRecognition:", err);
      recognitionStateRef.current = "idle";
      setMicOn(false);
      stopMicStream();
    }
  }, [onSelectSuggestion, stopMicStream]);

  const handleMicTap = useCallback(async () => {
    // When EVI is active it listens continuously — tap-to-speak would mute EVI and start
    // browser SpeechRecognition unnecessarily, causing infinite "network" error retries.
    if (voiceMode) return;

    if (micOn) {
      recognitionStateRef.current = "idle";
      isRestartingRef.current = false;
      try { recognitionRef.current?.abort(); } catch { /* ignore */ }
      recognitionRef.current = null;
      stopMicStream();
      setMicOn(false);
      setInputValue("");
      pendingTranscriptRef.current = "";
    } else {
      await startMicStream();
      startRecognition();
      setMicOn(true);
    }
  }, [micOn, voiceMode, startMicStream, startRecognition, stopMicStream]);

  // Suspend/resume SpeechRecognition around TTS playback
  useEffect(() => {
    if (isAudioPlaying) {
      if (recognitionRef.current && recognitionStateRef.current === "active") {
        recognitionStateRef.current = "suspended";
        isRestartingRef.current = false;
        try { recognitionRef.current.abort(); } catch { /* ignore */ }
      }
    } else {
      if (micOnRef.current && recognitionStateRef.current === "suspended" && recognitionRef.current) {
        recognitionStateRef.current = "active";
        try { recognitionRef.current.start(); } catch { /* ignore */ }
      }
    }
  }, [isAudioPlaying]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      recognitionStateRef.current = "idle";
      isRestartingRef.current = false;
      try { recognitionRef.current?.abort(); } catch { /* ignore */ }
      stopMicStream();
    };
  }, [stopMicStream]);

  // Suppress unused warning — analyserReady gates waveform canvas rendering indirectly via micOn
  void analyserReady;

  return (
    <div className="w-full pb-4">
      {/* Outer wrapper — plays teal border sweep once each time mic turns on */}
      <div
        className={borderActive ? "mic-border-spin p-[1.5px]" : ""}
        style={{ borderRadius: 16 }}
      >
      <div
        className="animate-caption-in"
        style={{
          background: "var(--panel-bg)",
          border: borderActive ? "none" : "1px solid var(--panel-border)",
          borderRadius: "14px",
          boxShadow: "var(--shadow-panel)",
          backdropFilter: "blur(16px)",
        }}
      >
        {/* Header: CLINT_OS label (left) + controls (right) */}
        <div
          className="flex items-center justify-between px-4 py-2.5"
          style={{ borderBottom: "1px solid var(--panel-border-subtle)", background: "var(--panel-header-bg)", borderRadius: "14px 14px 0 0" }}
        >
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Clint_OS
          </span>
          <div className="flex items-center gap-1">
            {onToggleMemoryGraph && (
              <button
                onClick={onToggleMemoryGraph}
                className={`w-7 h-7 rounded-full flex items-center justify-center icon-btn${memoryGraphOpen ? " active" : ""}`}
                aria-label="Memory Graph"
                title="Memory Graph"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="6" cy="6" r="3" />
                  <circle cx="18" cy="6" r="3" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="18" r="3" />
                  <line x1="8.5" y1="7.5" x2="15.5" y2="16.5" />
                  <line x1="15.5" y1="7.5" x2="8.5" y2="16.5" />
                </svg>
              </button>
            )}
            <VoiceCommandsInfo direction="up" size="sm" />
            <button
              onClick={onClose}
              className="transition-colors text-sm leading-none p-1 w-7 h-7 flex items-center justify-center rounded-full icon-btn"
              style={{ color: "var(--text-faint)" }}
              aria-label="Close captions"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Input bar */}
        {onSelectSuggestion && (
        <div className="px-4 pt-2.5 pb-3 flex items-center gap-2">
          {micOn ? (
            /* Listening mode: mic (pulsing) | waveform | stop */
            <>
              <button
                type="button"
                onClick={handleMicTap}
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 animate-mic-pulse transition-all duration-200"
                style={{ background: "rgba(131,201,219,0.2)", color: "#83C9DB" }}
                aria-label="Stop listening"
              >
                <MicSvg />
              </button>

              <canvas
                ref={waveformCanvasRef}
                width={300}
                height={24}
                style={{ height: 24, minWidth: 0 }}
                className="flex-1 opacity-80"
              />

              {(isThinking || isAudioPlaying) && onStop && (
                <button
                  type="button"
                  onClick={onStop}
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 icon-btn transition-all duration-200"
                  aria-label="Stop"
                >
                  <StopSvg />
                </button>
              )}
            </>
          ) : (
            /* Default mode: mic | text input | stop (when active) */
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = inputValue.trim();
                if (!trimmed) return;
                onSelectSuggestion(trimmed);
                setInputValue("");
                pendingTranscriptRef.current = "";
              }}
              className="flex items-center gap-2 w-full min-w-0"
            >
              {!voiceMode && (
              <button
                type="button"
                onClick={handleMicTap}
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 icon-btn"
                aria-label="Tap to speak"
              >
                <MicSvg />
              </button>
            )}

              <div className="relative flex-1 min-w-0">
                {!inputValue && suggestions && suggestions.length > 0 && (
                  <span
                    className="absolute inset-0 flex items-center px-4 text-[13px] font-mono pointer-events-none select-none transition-opacity duration-400"
                    style={{ color: "var(--input-placeholder)", opacity: placeholderVisible ? 1 : 0 }}
                  >
                    {suggestions[placeholderIndex % suggestions.length]}
                  </span>
                )}
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={suggestions && suggestions.length > 0 ? "" : "Type a question..."}
                maxLength={500}
                className="w-full rounded-full px-4 py-2 text-[13px] font-mono focus:outline-none transition-colors"
                style={{
                  background: "var(--input-bg)",
                  border: "1px solid var(--input-border)",
                  color: "var(--input-text)",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "var(--input-focus-border)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "var(--input-border)"; }}
              />
              </div>

              {(isThinking || isAudioPlaying) && onStop && (
                <button
                  type="button"
                  onClick={onStop}
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 icon-btn transition-all duration-200"
                  aria-label="Stop"
                >
                  <StopSvg />
                </button>
              )}
            </form>
          )}
        </div>
        )}
      </div>
      </div>
    </div>
  );
}

function MicSvg() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function StopSvg() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
      <rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  );
}
