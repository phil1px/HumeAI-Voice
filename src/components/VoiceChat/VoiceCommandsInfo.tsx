"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";

const VOICE_COMMANDS = [
  { label: "Projects", trigger: '"Show me your projects"', icon: "📂" },
  { label: "About", trigger: '"Tell me about yourself"', icon: "👤" },
  { label: "Open Chat", trigger: '"Open the chat panel"', icon: "💬" },
  { label: "Close Chat", trigger: '"Close the chat"', icon: "✕" },
  { label: "End Call", trigger: '"Hang up" or "End call"', icon: "📞" },
];

interface VoiceCommandsInfoProps {
  /** "up" = popover opens above button (default), "down" = opens below */
  direction?: "up" | "down";
  /** Button size variant */
  size?: "sm" | "md";
}

/**
 * Info button + popover showing available voice commands.
 * Popover renders via portal at document.body to escape any parent
 * stacking context created by backdrop-filter.
 */
export function VoiceCommandsInfo({ direction = "up", size = "md" }: VoiceCommandsInfoProps = {}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleToggle = () => {
    if (!open && buttonRef.current) {
      setRect(buttonRef.current.getBoundingClientRect());
    }
    setOpen((v) => !v);
  };

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (buttonRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Compute portal position from button rect
  const popoverStyle: React.CSSProperties = rect
    ? {
        position: "fixed",
        zIndex: 9999,
        width: 288,
        ...(direction === "up"
          ? { bottom: window.innerHeight - rect.top + 8, right: window.innerWidth - rect.right }
          : { top: rect.bottom + 8, right: window.innerWidth - rect.right }),
      }
    : { display: "none" };

  const popover = open && rect ? createPortal(
    <div
      className="animate-caption-in"
      style={{
        ...popoverStyle,
        background: "var(--panel-bg)",
        border: "1px solid var(--panel-border)",
        borderRadius: "14px",
        boxShadow: "var(--shadow-popover)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
      }}
    >
      <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--panel-border-subtle)" }}>
        <h3 className="text-xs font-mono font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          Voice Commands
        </h3>
      </div>
      <div className="px-4 py-3 space-y-3">
        {VOICE_COMMANDS.map((cmd) => (
          <div key={cmd.label} className="flex items-start gap-3">
            <span className="text-sm mt-0.5 opacity-60">{cmd.icon}</span>
            <div>
              <div className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{cmd.label}</div>
              <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--text-faint)" }}>{cmd.trigger}</div>
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body
  ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        onClick={handleToggle}
        className={`${size === "sm" ? "w-7 h-7" : "w-11 h-11"} rounded-full flex items-center justify-center icon-btn${open ? " active" : ""}`}
        aria-label="Voice command help"
      >
        <svg viewBox="0 0 24 24" fill="none" className={size === "sm" ? "w-3.5 h-3.5" : "w-4.5 h-4.5"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      </button>
      {popover}
    </>
  );
}
