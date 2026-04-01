"use client";

import { useState, useEffect, useRef, useCallback, type PointerEvent } from "react";

interface CaseStudyWindowProps {
  slug: string;
  title: string;
  index: number; // For cascading position
  onClose: () => void;
}

const WINDOW_W = 450;
const CASCADE_OFFSET = 30;

/**
 * Floating draggable window that renders a project case study from markdown.
 * Multiple instances can coexist — each offsets position for a cascade effect.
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

  // Drag handlers (same pattern as ChatPanel)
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
        maxHeight: "450px",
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

      {/* Scrollable content */}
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
  );
}

/** Simple markdown renderer — handles headings, paragraphs, lists, bold */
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

/** Format inline markdown: **bold** */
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
