"use client";

import { useState, useRef, useEffect } from "react";

const VOICE_COMMANDS = [
  { label: "Projects", trigger: '"Show me your projects"', icon: "📂" },
  { label: "About", trigger: '"Tell me about yourself"', icon: "👤" },
  { label: "Open Chat", trigger: '"Open the chat panel"', icon: "💬" },
  { label: "Close Chat", trigger: '"Close the chat"', icon: "✕" },
  { label: "End Call", trigger: '"Hang up" or "End call"', icon: "📞" },
];

/**
 * Info button + popover showing available voice commands.
 * Positioned next to the start button (RyBot-style).
 */
export function VoiceCommandsInfo() {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  return (
    <div className="relative" ref={popoverRef}>
      {/* Info trigger button */}
      <button
        onClick={() => setOpen((v) => !v)}
        className={`w-11 h-11 rounded-full flex items-center justify-center icon-btn${open ? " active" : ""}`}
        aria-label="Voice command help"
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-4.5 h-4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      </button>

      {/* Popover */}
      {open && (
        <div
          className="absolute bottom-full mb-3 right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 w-72 animate-caption-in z-50"
          style={{
            background: "var(--panel-bg)",
            border: "1px solid var(--panel-border)",
            borderRadius: "14px",
            boxShadow: "var(--shadow-popover)",
            backdropFilter: "blur(16px)",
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
        </div>
      )}
    </div>
  );
}
