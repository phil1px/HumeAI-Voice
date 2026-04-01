"use client";

import { useState, useCallback, type PointerEvent } from "react";

interface YouTubeWindowProps {
  videoId: string;
  title: string;
  index: number;
  onClose: () => void;
}

const WINDOW_W = 450;
const VIDEO_H = 253; // 16:9 ratio for 450px width
const CASCADE_OFFSET = 30;

/**
 * Extract YouTube video ID from various URL formats.
 * Supports: youtu.be/ID, youtube.com/watch?v=ID, youtube.com/embed/ID
 */
export function extractYouTubeId(url: string): string | null {
  // Already a plain ID (no slashes, no dots)
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) return url;

  try {
    const parsed = new URL(url);

    // youtu.be/ID
    if (parsed.hostname === "youtu.be") {
      return parsed.pathname.slice(1) || null;
    }

    // youtube.com/watch?v=ID
    if (parsed.hostname.includes("youtube.com")) {
      const v = parsed.searchParams.get("v");
      if (v) return v;

      // youtube.com/embed/ID
      const embedMatch = parsed.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch) return embedMatch[1];
    }
  } catch {
    // Not a valid URL
  }
  return null;
}

/**
 * Floating draggable window with an embedded YouTube player.
 * Same glass aesthetic as CaseStudyWindow.
 */
export function YouTubeWindow({ videoId, title, index, onClose }: YouTubeWindowProps) {
  const [pos, setPos] = useState({
    x: Math.min(window.innerWidth - WINDOW_W - 24, 120 + index * CASCADE_OFFSET),
    y: 80 + index * CASCADE_OFFSET,
  });
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      if (target.closest("button")) return;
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
    <div
      className="fixed z-50 animate-caption-in"
      style={{
        left: pos.x,
        top: pos.y,
        width: WINDOW_W,
        background: "var(--panel-bg)",
        border: "1px solid var(--panel-border)",
        borderRadius: "14px",
        boxShadow: "var(--shadow-window)",
        backdropFilter: "blur(20px)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Drag handle / header */}
      <div
        className="flex items-center justify-between px-4 py-3 cursor-grab active:cursor-grabbing select-none"
        style={{
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          background: "rgba(255, 255, 255, 0.03)",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[10px] font-mono font-semibold text-red-400 uppercase tracking-wider shrink-0">
            Video
          </span>
          <span className="text-xs font-medium text-white/70 truncate">
            {title}
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-white/30 hover:text-white/60 transition-colors text-sm leading-none p-1 shrink-0 ml-2"
          aria-label="Close video"
        >
          &times;
        </button>
      </div>

      {/* Embedded YouTube player */}
      <div style={{ width: WINDOW_W, height: VIDEO_H }}>
        <iframe
          width={WINDOW_W}
          height={VIDEO_H}
          src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          style={{ border: "none", display: "block" }}
        />
      </div>
    </div>
  );
}
