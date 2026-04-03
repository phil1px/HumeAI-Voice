"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type PointerEvent,
} from "react";
import { CASE_STUDY_MEDIA, type MediaItem } from "./caseStudyMedia";

interface CaseStudyWindowProps {
  slug: string;
  title: string;
  index: number;
  onClose: () => void;
}

const WINDOW_W = 480;
const CASCADE_OFFSET = 30;

/**
 * Floating draggable window that renders a project case study.
 * A media carousel sits above the text when media items are configured.
 */
export function CaseStudyWindow({ slug, title, index, onClose }: CaseStudyWindowProps) {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pos, setPos] = useState({
    x: Math.min(window.innerWidth - WINDOW_W - 24, 80 + index * CASCADE_OFFSET),
    y: 60 + index * CASCADE_OFFSET,
  });
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [lightbox, setLightbox] = useState<{ src: string; alt?: string } | null>(null);

  const media = CASE_STUDY_MEDIA[slug] ?? [];

  // Fetch markdown content
  useEffect(() => {
    setLoading(true);
    fetch(`/api/case-study?slug=${encodeURIComponent(slug)}`)
      .then((res) => res.json())
      .then((data) => {
        setContent(data.content ?? null);
        setLoading(false);
      })
      .catch(() => {
        setContent(null);
        setLoading(false);
      });
  }, [slug]);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      if (target.closest("button") || target.closest("iframe")) return;
      setDragging(true);
      setDragOffset({ x: e.clientX - pos.x, y: e.clientY - pos.y });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [pos]
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      setPos({
        x: Math.max(0, Math.min(e.clientX - dragOffset.x, window.innerWidth - WINDOW_W)),
        y: Math.max(0, e.clientY - dragOffset.y),
      });
    },
    [dragging, dragOffset]
  );

  const onPointerUp = useCallback(() => {
    setDragging(false);
  }, []);

  return (
    <>
      <div
        className="fixed z-50 animate-caption-in flex flex-col overflow-hidden"
        style={{
          left: pos.x,
          top: pos.y,
          width: WINDOW_W,
          maxHeight: media.length > 0 ? "700px" : "480px",
          background: "var(--panel-bg)",
          border: "1px solid var(--panel-border)",
          borderRadius: "14px",
          boxShadow: "var(--shadow-window)",
          backdropFilter: "blur(20px)",
        }}
      >
        {/* Drag handle / header */}
        <div
          className="flex items-center justify-between px-4 py-3 cursor-grab active:cursor-grabbing select-none shrink-0"
          style={{
            borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
            background: "rgba(255, 255, 255, 0.03)",
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-mono font-semibold text-emerald-400 uppercase tracking-wider shrink-0">
              Case Study
            </span>
            <span className="text-xs font-medium text-white/70 truncate">
              {title}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-white/30 hover:text-white/60 transition-colors text-sm leading-none p-1 shrink-0 ml-2"
            aria-label="Close case study"
          >
            &times;
          </button>
        </div>

        {/* Carousel — only rendered when media is configured */}
        {media.length > 0 && (
          <div className="shrink-0" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <Carousel items={media} onImageClick={(src, alt) => setLightbox({ src, alt })} />
          </div>
        )}

        {/* Scrollable text content */}
        <div className="flex-1 overflow-y-auto px-5 py-4" style={{ scrollBehavior: "smooth" }}>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <span className="text-xs font-mono text-white/30">Loading case study...</span>
            </div>
          ) : content ? (
            <MarkdownContent content={content} />
          ) : (
            <p className="text-xs font-mono text-white/30">Case study not found.</p>
          )}
        </div>
      </div>

      {/* Lightbox portal */}
      {lightbox && (
        <Lightbox
          src={lightbox.src}
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
        />
      )}
    </>
  );
}

// ─── Carousel ────────────────────────────────────────────────────────────────

function Carousel({
  items,
  onImageClick,
}: {
  items: MediaItem[];
  onImageClick: (src: string, alt?: string) => void;
}) {
  const [current, setCurrent] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const total = items.length;
  const item = items[current];

  const goNext = useCallback(() => {
    setDir("next");
    setCurrent((c) => (c + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    setDir("prev");
    setCurrent((c) => (c - 1 + total) % total);
  }, [total]);

  const goTo = useCallback((i: number) => {
    setDir(i > current ? "next" : "prev");
    setCurrent(i);
  }, [current]);

  // Reset the 3-second timer whenever the slide changes or paused state toggles
  useEffect(() => {
    if (total <= 1 || paused || items[current].type === "video") return;
    timerRef.current = setInterval(goNext, 3000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [current, paused, total, goNext, items]);

  return (
    <div
      className="relative w-full bg-black/40 select-none overflow-hidden"
      style={{ aspectRatio: "16/9" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Slide — key triggers remount + CSS animation on each change */}
      <div
        key={current}
        className={`absolute inset-0 ${dir === "next" ? "animate-carousel-next" : "animate-carousel-prev"}`}
      >
        {item.type === "image" ? (
          <img
            src={item.src}
            alt={item.alt ?? ""}
            className="w-full h-full object-cover cursor-zoom-in"
            draggable={false}
            onClick={() => onImageClick(item.src, item.alt)}
          />
        ) : (
          <iframe
            src={item.src}
            title={item.alt ?? "Video"}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>

      {/* Left arrow */}
      {total > 1 && (
        <button
          onClick={goPrev}
          className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 z-10"
          style={{ background: "rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.12)" }}
          aria-label="Previous"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-white/70">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      {/* Right arrow */}
      {total > 1 && (
        <button
          onClick={goNext}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 z-10"
          style={{ background: "rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.12)" }}
          aria-label="Next"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-white/70">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}

      {/* Dot indicators */}
      {total > 1 && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
          {items.map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              aria-label={`Slide ${i + 1}`}
              className="transition-all duration-200"
              style={{
                width: i === current ? 16 : 6,
                height: 6,
                borderRadius: 3,
                background: i === current ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.30)",
              }}
            />
          ))}
        </div>
      )}

      {/* Zoom hint for images */}
      {item.type === "image" && (
        <div
          className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[9px] font-mono text-white/40 z-10 pointer-events-none"
          style={{ background: "rgba(0,0,0,0.4)" }}
        >
          tap to expand
        </div>
      )}
    </div>
  );
}

// ─── Lightbox ─────────────────────────────────────────────────────────────────

function Lightbox({ src, alt, onClose }: { src: string; alt?: string; onClose: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleExpanded = useCallback(() => {
    if (!expanded && imgRef.current?.requestFullscreen) {
      imgRef.current.requestFullscreen().catch(() => setExpanded(true));
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setExpanded(false);
    }
  }, [expanded]);

  // Sync expanded state with browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.88)", backdropFilter: "blur(8px)" }}
      onClick={onClose}
    >
      <div
        className="relative flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt ?? ""}
          className="block object-contain rounded-lg"
          style={{
            maxWidth: "90vw",
            maxHeight: "88vh",
            boxShadow: "0 24px 80px rgba(0,0,0,0.8)",
          }}
          draggable={false}
        />

        {/* Controls top-right */}
        <div className="absolute top-3 right-3 flex items-center gap-2">
          {/* Fullscreen toggle */}
          <button
            onClick={toggleExpanded}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
            style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.14)" }}
            title="Full screen"
            aria-label="Toggle fullscreen"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-white/70">
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          </button>

          {/* Close */}
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors text-white/70 hover:text-white text-lg leading-none"
            style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.14)" }}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        {/* Caption */}
        {alt && (
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded text-[11px] font-mono text-white/60 whitespace-nowrap"
            style={{ background: "rgba(0,0,0,0.5)" }}
          >
            {alt}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Markdown renderer ────────────────────────────────────────────────────────

function MarkdownContent({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];
  let key = 0;

  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={key++} className="list-disc list-inside space-y-1 mb-4 text-[13px] text-white/70 leading-relaxed">
          {listItems.map((item, i) => (
            <li key={i}>{formatInline(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("# ")) {
      flushList();
      elements.push(
        <h1 key={key++} className="text-lg font-semibold text-white/90 mb-3 mt-1">
          {trimmed.slice(2)}
        </h1>
      );
    } else if (trimmed.startsWith("## ")) {
      flushList();
      elements.push(
        <h2 key={key++} className="text-sm font-semibold text-white/80 mb-2 mt-5 uppercase tracking-wider">
          {trimmed.slice(3)}
        </h2>
      );
    } else if (trimmed.startsWith("### ")) {
      flushList();
      elements.push(
        <h3 key={key++} className="text-sm font-medium text-white/70 mb-2 mt-3">
          {trimmed.slice(4)}
        </h3>
      );
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      listItems.push(trimmed.slice(2));
    } else if (trimmed === "") {
      flushList();
    } else {
      flushList();
      elements.push(
        <p key={key++} className="text-[13px] text-white/70 leading-relaxed mb-3">
          {formatInline(trimmed)}
        </p>
      );
    }
  }
  flushList();

  return <>{elements}</>;
}

function formatInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="text-white/90 font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}
