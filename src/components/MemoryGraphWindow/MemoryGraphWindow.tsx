"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  Component,
  type PointerEvent,
  type ReactNode,
} from "react";
import { MemoryGraph } from "@supermemory/memory-graph";

interface MemoryGraphWindowProps {
  index: number;
  onClose: () => void;
  onAskAbout?: (question: string) => void;
}

const WINDOW_W = 550;
const WINDOW_H = 450;
const FULLSCREEN_PAD = 24;

const PROXY_URL = process.env.NEXT_PUBLIC_PROXY_URL ?? "";

/** Error boundary to catch MemoryGraph render crashes */
class GraphErrorBoundary extends Component<
  { children: ReactNode; key?: string },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[11px] font-mono text-white/30">
            Unable to render graph
          </span>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Center position for the window */
function getCenteredPos() {
  if (typeof window === "undefined") return { x: 100, y: 60 };
  return {
    x: Math.round((window.innerWidth - WINDOW_W) / 2),
    y: Math.round((window.innerHeight - WINDOW_H) / 2),
  };
}

/**
 * Floating draggable window that renders the Supermemory knowledge graph.
 * Supports fullscreen toggle, glass background, and a list view with clickable entries.
 */
export function MemoryGraphWindow({ index, onClose, onAskAbout }: MemoryGraphWindowProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [documents, setDocuments] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [view, setView] = useState<"graph" | "list">("graph");
  const [pos, setPos] = useState(getCenteredPos);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  // Store windowed position before going fullscreen
  const savedPosRef = useRef(pos);
  const containerRef = useRef<HTMLDivElement>(null);

  // Fetch graph data
  useEffect(() => {
    if (!PROXY_URL) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(`${PROXY_URL}/knowledge-graph`)
      .then((res) => res.json())
      .then((data) => {
        const docs = data.documents ?? [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const enriched = docs.map((d: any) => ({
          ...d,
          id: d.id ?? d.documentId ?? crypto.randomUUID(),
          title: d.title ?? "Untitled",
          content: d.content ?? d.summary ?? "",
          memoryEntries: d.memories ?? d.memoryEntries ?? [],
        }));
        setDocuments(enriched);
        setLoading(false);
      })
      .catch(() => {
        setDocuments([]);
        setLoading(false);
      });
  }, []);

  // Toggle fullscreen
  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      setPos(savedPosRef.current);
      setIsFullscreen(false);
    } else {
      savedPosRef.current = pos;
      setPos({ x: FULLSCREEN_PAD, y: FULLSCREEN_PAD });
      setIsFullscreen(true);
    }
  }, [isFullscreen, pos]);

  // Drag handlers (disabled in fullscreen)
  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (isFullscreen) return;
      const target = e.target as HTMLElement;
      if (target.closest("button")) return;
      setDragging(true);
      setDragOffset({ x: e.clientX - pos.x, y: e.clientY - pos.y });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [pos, isFullscreen]
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      setPos({
        x: Math.max(
          0,
          Math.min(e.clientX - dragOffset.x, window.innerWidth - WINDOW_W)
        ),
        y: Math.max(
          0,
          Math.min(e.clientY - dragOffset.y, window.innerHeight - 60)
        ),
      });
    },
    [dragging, dragOffset]
  );

  const onPointerUp = useCallback(() => {
    setDragging(false);
  }, []);

  // Collect all memory entries across all documents
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allMemories: { memory: string; docTitle: string }[] = [];
  if (documents) {
    for (const doc of documents) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const entry of doc.memoryEntries ?? []) {
        const text = typeof entry === "string" ? entry : entry.content ?? entry.memory ?? entry.text ?? "";
        if (text) allMemories.push({ memory: text, docTitle: doc.title });
      }
    }
  }

  // Compute dimensions
  const width = isFullscreen
    ? window.innerWidth - FULLSCREEN_PAD * 2
    : WINDOW_W;
  const height = isFullscreen
    ? window.innerHeight - FULLSCREEN_PAD * 2
    : WINDOW_H;

  return (
    <div
      ref={containerRef}
      className="fixed z-50 flex flex-col overflow-hidden transition-all duration-300 ease-out"
      style={{
        width,
        height,
        left: pos.x,
        top: pos.y,
        background: "rgba(10, 14, 20, 0.65)",
        backdropFilter: "blur(24px) saturate(1.2)",
        WebkitBackdropFilter: "blur(24px) saturate(1.2)",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        borderRadius: isFullscreen ? 16 : 14,
        boxShadow: "var(--shadow-window)",
      }}
    >
      {/* Header — draggable */}
      <div
        className={`flex items-center justify-between px-4 py-2.5 select-none ${
          isFullscreen ? "cursor-default" : "cursor-grab active:cursor-grabbing"
        }`}
        style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div className="flex items-center gap-2">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-cyan-400/60"
          >
            <circle cx="6" cy="6" r="3" />
            <circle cx="18" cy="6" r="3" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="18" r="3" />
            <line x1="8.5" y1="7.5" x2="15.5" y2="16.5" />
            <line x1="15.5" y1="7.5" x2="8.5" y2="16.5" />
          </svg>
          <span className="text-[11px] font-mono font-medium text-white/50 tracking-wider uppercase">
            Memory Graph
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* View toggle — only show when data is loaded */}
          {!loading && documents && documents.length > 0 && (
            <button
              onClick={() => setView(view === "graph" ? "list" : "graph")}
              className="text-white/30 hover:text-white/60 transition-colors p-1"
              title={view === "graph" ? "List view" : "Graph view"}
            >
              {view === "graph" ? (
                /* List icon */
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" />
                  <line x1="3" y1="12" x2="3.01" y2="12" />
                  <line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>
              ) : (
                /* Graph icon */
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="6" cy="6" r="3" />
                  <circle cx="18" cy="6" r="3" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="18" r="3" />
                  <line x1="8.5" y1="7.5" x2="15.5" y2="16.5" />
                  <line x1="15.5" y1="7.5" x2="8.5" y2="16.5" />
                </svg>
              )}
            </button>
          )}

          {/* Fullscreen toggle */}
          <button
            onClick={toggleFullscreen}
            className="text-white/30 hover:text-white/60 transition-colors p-1"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 14 10 14 10 20" />
                <polyline points="20 10 14 10 14 4" />
                <line x1="14" y1="10" x2="21" y2="3" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            )}
          </button>

          {/* Close */}
          <button
            onClick={onClose}
            className="text-white/30 hover:text-white/60 text-lg leading-none transition-colors p-1"
          >
            &times;
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 relative overflow-hidden">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-6 h-6 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin" />
              <span className="text-[11px] font-mono text-white/40">
                Loading graph...
              </span>
            </div>
          </div>
        ) : !documents || documents.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[11px] font-mono text-white/30">
              No memory data available
            </span>
          </div>
        ) : view === "graph" ? (
          <GraphErrorBoundary>
            <MemoryGraph
              documents={documents}
              isLoading={false}
              variant="console"
            />
          </GraphErrorBoundary>
        ) : (
          /* List view */
          <div className="absolute inset-0 overflow-y-auto px-4 py-3">
            {allMemories.length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <span className="text-[11px] font-mono text-white/30">
                  No memory entries
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {onAskAbout && (
                  <p className="text-[10px] font-mono text-white/25 mb-2 tracking-wide uppercase">
                    Tap a memory to ask about it
                  </p>
                )}
                {allMemories.map((item, i) => (
                  <button
                    key={i}
                    onClick={() => onAskAbout?.(item.memory)}
                    disabled={!onAskAbout}
                    className={`text-left px-3 py-2 rounded-lg text-[12px] font-mono text-white/60 leading-relaxed transition-all duration-150 ${
                      onAskAbout
                        ? "hover:bg-white/8 hover:text-white/85 active:bg-white/12 cursor-pointer"
                        : "cursor-default"
                    }`}
                    style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)" }}
                  >
                    <span className="text-cyan-400/40 mr-2 text-[10px]">▸</span>
                    {item.memory}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
