"use client";

import { useState, useCallback, type FormEvent } from "react";

interface ChatInputProps {
  onSend: (message: string) => void;
  onFocus: () => void;
  disabled?: boolean;
}

export function ChatInput({ onSend, onFocus, disabled }: ChatInputProps) {
  const [input, setInput] = useState("");

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || disabled) return;
      onSend(trimmed);
      setInput("");
    },
    [input, disabled, onSend]
  );

  return (
    <form onSubmit={handleSubmit} className="flex gap-2 p-3 border-t border-white/10">
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onFocus={onFocus}
        placeholder="Ask me anything about my work..."
        disabled={disabled}
        maxLength={500}
        className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/30 disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={disabled || !input.trim()}
        className="px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/10 rounded-lg text-sm text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >
        Send
      </button>
    </form>
  );
}
