"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { Message } from "@/hooks/useConversation";
import { VoiceCommandsInfo } from "./VoiceCommandsInfo";

interface CaptionsProps {
  messages: Message[];
  isVisible: boolean;
  isThinking?: boolean;
  isListening?: boolean;
  onStop?: () => void;
  onClose: () => void;
  onOpenCaseStudy?: (slug: string, title: string) => void;
  onOpenYouTube?: (url: string, title: string) => void;
  suggestions?: string[];
  onSelectSuggestion?: (text: string) => void;
  /** When true, EVI handles voice input — mic button controls EVI mute instead of browser SpeechRecognition */
  voiceMode?: boolean;
  /** Explicitly unmute EVI mic (start listening) */
  onUnmuteEVIMic?: () => void;
  /** Explicitly mute EVI mic (stop listening) */
  onMuteEVIMic?: () => void;
  /** EVI mic FFT data for waveform visualization (used when voiceMode is true) */
  micFftData?: number[];
  /** Current audio duration in seconds for typewriter sync */
  audioDuration?: number;
  /** When true, ClintOS is playing TTS audio — pause SpeechRecognition to prevent feedback loop */
  isAudioPlaying?: boolean;
  /** Toggle the memory graph window */
  onToggleMemoryGraph?: () => void;
  /** Whether memory graph is currently open (for active state) */
  memoryGraphOpen?: boolean;
}

/**
 * Live captions panel positioned above the control bar.
 * Shows conversation transcript with speaker labels.
 * The latest message types out with a typewriter animation.
 */
export function Captions({ messages, isVisible, isThinking, isListening, onStop, onClose, onOpenCaseStudy, onOpenYouTube, suggestions, onSelectSuggestion, voiceMode, onUnmuteEVIMic, onMuteEVIMic, micFftData, audioDuration, isAudioPlaying, onToggleMemoryGraph, memoryGraphOpen }: CaptionsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [inputValue, setInputValue] = useState("");

  // Mic is either off or on (continuous listening)
  const [micOn, setMicOn] = useState(false);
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

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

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
      // This catches the race window between abort() being called and the final
      // onresult firing with the bot's own voice.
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
      // Guard against restart storms — isRestartingRef is set for 200ms around start()
      if (isRestartingRef.current) return;
      // Only auto-restart if: mic is on, state is actively listening (not suspended or idle)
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
      // Restart on non-fatal errors if mic is still intentionally on and in active state
      if (
        micOnRef.current &&
        recognitionStateRef.current === "active" &&
        event.error !== "not-allowed" &&
        event.error !== "service-not-allowed"
      ) {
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

  // Handle mic button tap — toggle continuous listening on/off.
  // Always uses browser SpeechRecognition for reliable capture regardless of EVI state.
  // Mutes EVI's VAD while recording to prevent double-processing.
  const handleMicTap = useCallback(async () => {
    if (micOn) {
      // Turn off — mark idle first so onend does not restart
      recognitionStateRef.current = "idle";
      isRestartingRef.current = false;
      try { recognitionRef.current?.abort(); } catch { /* ignore */ }
      recognitionRef.current = null;
      stopMicStream();
      if (voiceMode) onUnmuteEVIMic?.(); // re-enable EVI VAD
      setMicOn(false);
      setInputValue("");
      pendingTranscriptRef.current = "";
    } else {
      // Turn on
      if (voiceMode) onMuteEVIMic?.(); // prevent EVI from double-processing while we record
      await startMicStream();
      startRecognition();
      setMicOn(true);
    }
  }, [micOn, voiceMode, onUnmuteEVIMic, onMuteEVIMic, startMicStream, startRecognition, stopMicStream]);

  // Suspend/resume SpeechRecognition around TTS playback to prevent feedback loop.
  // Uses abort() (immediate) rather than stop() (waits for current utterance) so the
  // recognizer stops before any bot audio reaches the microphone.
  useEffect(() => {
    if (isAudioPlaying) {
      // TTS started — abort immediately and move to suspended state
      if (recognitionRef.current && recognitionStateRef.current === "active") {
        recognitionStateRef.current = "suspended";
        isRestartingRef.current = false; // cancel any pending onend restart
        try { recognitionRef.current.abort(); } catch { /* ignore */ }
      }
    } else {
      // TTS ended — resume if mic is on and we were suspended (not intentionally idle)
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

  if (!isVisible) return null;

  const pastMessages = messages.slice(0, -1);
  const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div
      className="w-full max-w-[500px] mb-3 animate-caption-in"
      style={{
        background: "var(--panel-bg)",
        border: "1px solid var(--panel-border)",
        borderRadius: "12px",
        boxShadow: "var(--shadow-panel)",
        backdropFilter: "blur(16px)",
      }}
    >
      {/* Header */}
      <div
        className="relative flex justify-between items-center px-4 py-2.5"
        style={{
          borderBottom: "1px solid var(--panel-border-subtle)",
          background: "var(--panel-header-bg)",
        }}
      >
        <span className="text-[10px] font-mono font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          Clint_OS
        </span>
        <div className="flex items-center gap-1">
          {/* Memory graph toggle */}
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

          {/* Info / voice commands */}
          <VoiceCommandsInfo direction="up" size="sm" />

          {/* Close */}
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

      {/* Captions content */}
      <div ref={scrollRef} className="px-4 py-3 max-h-[310px] overflow-y-auto" style={{ scrollBehavior: "smooth" }}>
        {pastMessages.map((msg, i) => (
          <CaptionEntry key={i} message={msg} typewriter={false} onOpenCaseStudy={onOpenCaseStudy} onOpenYouTube={onOpenYouTube} />
        ))}

        {latestMessage && (
          <CaptionEntry
            key={`latest-${messages.length}`}
            message={latestMessage}
            typewriter={latestMessage.role === "assistant"}
            audioDuration={latestMessage.role === "assistant" ? audioDuration : undefined}
            onOpenCaseStudy={onOpenCaseStudy}
            onOpenYouTube={onOpenYouTube}
            onProgress={() => {
              if (scrollRef.current) {
                scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
              }
            }}
          />
        )}

        {isThinking && (
          <div className="mb-2.5 last:mb-0 animate-caption-entry">
            <div className="text-[10px] font-mono font-semibold uppercase tracking-wider mb-0.5" style={{ color: "var(--text-label-assistant)" }}>
              Clint_OS
            </div>
            <p className="text-[13px] font-mono leading-relaxed" style={{ color: "var(--text-muted)" }}>
              Thinking
              <span className="inline-flex w-6">
                <span className="animate-thinking-dots">...</span>
              </span>
            </p>
          </div>
        )}

        {isListening && !isThinking && (
          <div className="mb-2.5 last:mb-0 animate-caption-entry">
            <div className="text-[10px] font-mono font-semibold uppercase tracking-wider mb-0.5" style={{ color: "var(--text-label-user)" }}>
              Listening
            </div>
            <p className="text-[13px] font-mono leading-relaxed italic" style={{ color: "var(--text-muted)" }}>
              Speak your question...
            </p>
          </div>
        )}

        {messages.length === 0 && !isThinking && !isListening && (
          <p className="text-xs font-mono italic" style={{ color: "var(--text-faint)" }}>
            Captions will appear here when the conversation starts...
          </p>
        )}

        {suggestions && suggestions.length > 0 && onSelectSuggestion && (
          <div className="flex flex-wrap gap-1.5 mt-3 pt-3" style={{ borderTop: "1px solid var(--panel-border-subtle)" }}>
            {suggestions.map((text) => (
              <button
                key={text}
                onClick={() => onSelectSuggestion(text)}
                className="px-3 py-1.5 text-[11px] font-mono rounded-full chip-btn"
              >
                {text}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Input bar */}
      {onSelectSuggestion && (
        <div
          className="px-4 pt-2.5 pb-4 flex items-center gap-2"
          style={{ borderTop: "1px solid var(--panel-border-subtle)" }}
        >
          {micOn ? (
            /* Listening mode: mic (red, pulsing) | waveform | mute */
            <>
              <button
                type="button"
                onClick={handleMicTap}
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-red-500/30 text-red-400 animate-mic-pulse transition-all duration-200"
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
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300 transition-all duration-200"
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
              <button
                type="button"
                onClick={handleMicTap}
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 icon-btn"
                aria-label="Tap to speak"
              >
                <MicSvg />
              </button>

              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Type a question..."
                maxLength={500}
                className="flex-1 min-w-0 rounded-full px-4 py-2 text-[13px] font-mono focus:outline-none transition-colors"
                style={{
                  background: "var(--input-bg)",
                  border: "1px solid var(--input-border)",
                  color: "var(--input-text)",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "var(--input-focus-border)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "var(--input-border)"; }}
              />

              {(isThinking || isAudioPlaying) && onStop && (
                <button
                  type="button"
                  onClick={onStop}
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300 transition-all duration-200"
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

interface CaptionEntryProps {
  message: Message;
  typewriter: boolean;
  audioDuration?: number;
  onProgress?: () => void;
  onOpenCaseStudy?: (slug: string, title: string) => void;
  onOpenYouTube?: (url: string, title: string) => void;
}

function CaptionEntry({ message, typewriter, audioDuration, onProgress, onOpenCaseStudy, onOpenYouTube }: CaptionEntryProps) {
  const [displayedChars, setDisplayedChars] = useState(typewriter ? 0 : message.content.length);
  const contentRef = useRef(message.content);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (message.content !== contentRef.current) {
      contentRef.current = message.content;
      if (message.isStreaming) {
        // During streaming, always show all received chars — the stream IS the animation
        setDisplayedChars(message.content.length);
      } else {
        setDisplayedChars(typewriter ? 0 : message.content.length);
      }
    }
  }, [message.content, message.isStreaming, typewriter]);

  const speedRef = useRef<{ intervalMs: number; charsPerTick: number }>({ intervalMs: 30, charsPerTick: 2 });

  useEffect(() => {
    if (!typewriter) return;
    const totalChars = message.content.length;

    if (audioDuration && audioDuration > 0) {
      const targetMs = audioDuration * 1000 * 0.92;
      const msPerChar = targetMs / totalChars;
      if (msPerChar >= 16) {
        speedRef.current = { intervalMs: msPerChar, charsPerTick: 1 };
      } else {
        const charsPerTick = Math.ceil(16 / msPerChar);
        speedRef.current = { intervalMs: 16, charsPerTick };
      }
    } else {
      speedRef.current = { intervalMs: 1000 / 14, charsPerTick: 1 };
    }
  }, [typewriter, message.content.length, audioDuration]);

  useEffect(() => {
    if (!typewriter || displayedChars >= message.content.length) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    if (intervalRef.current) return;

    const { intervalMs, charsPerTick } = speedRef.current;

    intervalRef.current = setInterval(() => {
      setDisplayedChars((prev) => {
        const next = Math.min(prev + charsPerTick, message.content.length);
        if (next >= message.content.length && intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        onProgress?.();
        return next;
      });
    }, intervalMs);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typewriter, message.content.length]);

  const visibleText = typewriter
    ? message.content.slice(0, displayedChars)
    : message.content;

  return (
    <div className="mb-2.5 last:mb-0 animate-caption-entry">
      <div
        className="text-[10px] font-mono font-semibold uppercase tracking-wider mb-0.5"
        style={{ color: message.role === "user" ? "var(--text-label-user)" : "var(--text-label-assistant)" }}
      >
        {message.role === "user" ? "You" : "Clint_OS"}
      </div>
      <p className="text-[13px] font-mono leading-relaxed" style={{ color: "var(--text-primary)" }}>
        {visibleText}
        {!message.isStreaming && typewriter && displayedChars < message.content.length && (
          <span className="animate-pulse text-white/40">|</span>
        )}
      </p>

      {message.attachments?.filter((a) => a.type === "case_study").map((att, i) => (
        <button
          key={`cs-${i}`}
          onClick={() => onOpenCaseStudy?.(att.url, att.title ?? "Case Study")}
          className="mt-1.5 text-[11px] font-mono text-emerald-400/80 hover:text-emerald-300 transition-colors block"
        >
          View case study &rarr; {att.title}
        </button>
      ))}

      {message.attachments?.filter((a) => a.type === "link").map((att, i) => (
        <a
          key={`link-${i}`}
          href={att.url}
          target="_blank"
          rel="noopener noreferrer"
          {...(att.url.toLowerCase().endsWith(".pdf") ? { download: true } : {})}
          className="mt-1.5 text-[11px] font-mono text-sky-400/80 hover:text-sky-300 transition-colors flex items-center gap-1 block"
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3 shrink-0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          {att.title ?? "Download"}
        </a>
      ))}

      {message.attachments?.filter((a) => a.type === "youtube").map((att, i) => (
        <button
          key={`yt-${i}`}
          onClick={() => onOpenYouTube?.(att.url, att.title ?? "Video")}
          className="mt-1.5 text-[11px] font-mono text-red-400/80 hover:text-red-300 transition-colors flex items-center gap-1.5 block"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 shrink-0">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
          </svg>
          Watch video &rarr; {att.title}
        </button>
      ))}
    </div>
  );
}
