"use client";

import { useEffect, useRef, useState } from "react";
import type { Message } from "@/hooks/useConversation";

interface TranscriptAreaProps {
  messages: Message[];
  isThinking?: boolean;
  isListening?: boolean;
  /** EVI mic FFT data — when present, drives a live waveform in the listening indicator */
  micFftData?: number[];
  audioDuration?: number;
  onOpenCaseStudy?: (slug: string, title: string) => void;
  onOpenYouTube?: (url: string, title: string) => void;
  suggestions?: string[];
  onSelectSuggestion?: (text: string) => void;
}

/**
 * Ambient transcript layer — floats between the hero and composer.
 * Messages are anchored to the bottom and fade upward into the hero art.
 */
export function TranscriptArea({
  messages,
  isThinking,
  isListening,
  micFftData,
  audioDuration,
  onOpenCaseStudy,
  onOpenYouTube,
  suggestions,
  onSelectSuggestion,
}: TranscriptAreaProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isThinking, isListening]);

  const pastMessages = messages.slice(0, -1);
  const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div className="relative h-full w-full max-w-[500px] overflow-hidden flex flex-col">
      {/* Top fade — dissolves oldest messages into the background */}
      <div
        className="absolute top-0 inset-x-0 h-16 pointer-events-none z-10"
        style={{ background: "linear-gradient(to bottom, #000000 0%, transparent 100%)" }}
      />
      {/* Scrollable area — messages anchor to bottom via inner flex justify-end */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        style={{ scrollBehavior: "smooth" }}
      >
        <div className="min-h-full flex flex-col justify-end pb-2">
          {pastMessages.map((msg, i) => (
            <CaptionEntry
              key={i}
              message={msg}
              typewriter={false}
              onOpenCaseStudy={onOpenCaseStudy}
              onOpenYouTube={onOpenYouTube}
            />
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
              <div
                className="text-[10px] font-mono font-semibold uppercase tracking-wider mb-0.5"
                style={{ color: "var(--text-label-assistant)" }}
              >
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
              <div
                className="text-[10px] font-mono font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-label-user)" }}
              >
                Listening
              </div>
              <MicWaveform fftData={micFftData} />
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ─── MicWaveform ──────────────────────────────────────────────────────────────

/** Animated bars driven by EVI mic FFT data. Falls back to a breathing pulse when silent. */
function MicWaveform({ fftData }: { fftData?: number[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fftRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    fftRef.current = fftData ?? [];
  }, [fftData]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const BAR_W = 2;
    const GAP = 2;
    const H = canvas.height;
    let tick = 0;

    const draw = () => {
      const W = canvas.clientWidth;
      if (canvas.width !== W) canvas.width = W;
      const BAR_COUNT = Math.floor(W / (BAR_W + GAP));
      ctx.clearRect(0, 0, W, H);

      const fft = fftRef.current;
      const hasFft = fft.length > 0;
      const step = hasFft ? Math.max(1, Math.floor(fft.length / BAR_COUNT)) : 1;
      tick += 0.06;

      for (let i = 0; i < BAR_COUNT; i++) {
        let val = 0;
        if (hasFft) {
          val = fft[i * step] ?? 0;
        } else {
          // Breathing idle animation
          val = 0.06 + 0.04 * Math.sin(tick + i * 0.4);
        }
        const barH = Math.max(2, val * H);
        const x = i * (BAR_W + GAP);
        const y = (H - barH) / 2;
        const opacity = hasFft && val > 0.05 ? 0.35 + val * 0.65 : 0.22;
        ctx.fillStyle = `rgba(96, 165, 250, ${opacity})`;
        ctx.fillRect(x, y, BAR_W, barH);
      }
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={300}
      height={20}
      style={{ width: "100%", height: 20, display: "block" }}
    />
  );
}

// ─── CaptionEntry ─────────────────────────────────────────────────────────────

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
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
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
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typewriter, message.content.length]);

  const visibleText = typewriter ? message.content.slice(0, displayedChars) : message.content;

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
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
          Watch video &rarr; {att.title}
        </button>
      ))}
    </div>
  );
}
