"use client";

import { useState, useCallback, useRef, useEffect, type FormEvent } from "react";
import type { Message } from "@/hooks/useConversation";
import { RichChatMessages } from "./RichChatMessages";
import { SuggestionChips } from "@/components/VoiceChat/SuggestionChips";

const PANEL_W = 400;
const PANEL_H = 520;

interface ChatPanelProps {
  messages: Message[];
  isLoading: boolean;
  isOpen: boolean;
  onClose: () => void;
  onSendText: (text: string) => void;
  disabled: boolean;
  onOpenCaseStudy?: (slug: string, title: string) => void;
}

export function ChatPanel({
  messages,
  isLoading,
  isOpen,
  onClose,
  onSendText,
  disabled,
  onOpenCaseStudy,
}: ChatPanelProps) {
  const [input, setInput] = useState("");

  // Position state — default to bottom-right with padding
  const [pos, setPos] = useState({ x: -1, y: -1 });
  const dragging = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement>(null);

  // Set initial position once on first open
  useEffect(() => {
    if (isOpen && pos.x === -1) {
      setPos({
        x: window.innerWidth - PANEL_W - 24,
        y: window.innerHeight - PANEL_H - 24,
      });
    }
  }, [isOpen, pos.x]);

  // Drag handlers
  const onPointerDown = useCallback((e: React.PointerEvent) => {
    // Only drag from the header area
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("input") || target.closest("form")) return;

    dragging.current = true;
    dragOffset.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [pos]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return;
    const newX = Math.max(0, Math.min(window.innerWidth - PANEL_W, e.clientX - dragOffset.current.x));
    const newY = Math.max(0, Math.min(window.innerHeight - PANEL_H, e.clientY - dragOffset.current.y));
    setPos({ x: newX, y: newY });
  }, []);

  const onPointerUp = useCallback(() => {
    dragging.current = false;
  }, []);

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || disabled) return;
      onSendText(trimmed);
      setInput("");
    },
    [input, disabled, onSendText]
  );

  const showSuggestions = !isLoading && !disabled && messages.length > 0;

  if (!isOpen) return null;

  return (
    <div
      ref={panelRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="fixed z-40 flex flex-col bg-black/70 backdrop-blur-2xl border border-white/[0.08] rounded-2xl shadow-2xl shadow-black/50 overflow-hidden animate-fade-in"
      style={{
        width: PANEL_W,
        maxHeight: PANEL_H,
        left: pos.x,
        top: pos.y,
      }}
    >
      {/* Header — drag handle */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] cursor-grab active:cursor-grabbing select-none">
        <div className="flex items-center gap-2">
          <div className="flex gap-0.5">
            <span className="w-1 h-1 rounded-full bg-white/20" />
            <span className="w-1 h-1 rounded-full bg-white/20" />
            <span className="w-1 h-1 rounded-full bg-white/20" />
          </div>
          <h2 className="text-sm font-medium text-white/60 tracking-wide">
            Chat
          </h2>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-full text-white/40 hover:text-white/70 hover:bg-white/[0.08] transition-colors"
          aria-label="Close panel"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-4 h-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Messages */}
      <RichChatMessages messages={messages} isLoading={isLoading} onOpenCaseStudy={onOpenCaseStudy} />

      {/* Suggestion chips */}
      {showSuggestions && (
        <div className="px-4 pb-2">
          <SuggestionChips
            onSelect={onSendText}
            messageCount={messages.length}
          />
        </div>
      )}

      {/* Text input */}
      <form
        onSubmit={handleSubmit}
        className="flex gap-2 px-4 py-3 border-t border-white/[0.08]"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message..."
          disabled={disabled}
          maxLength={500}
          className="flex-1 bg-white/[0.05] border border-white/[0.1] rounded-full px-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/20 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !input.trim()}
          className="p-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-white/60 hover:text-white transition-colors disabled:opacity-30"
          aria-label="Send message"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-4 h-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </form>
    </div>
  );
}
