"use client";

import { useMemo } from "react";

interface SuggestionChipsProps {
  onSelect: (text: string) => void;
  messageCount: number;
}

const FOLLOW_UP_POOLS = [
  // Early conversation (after intro)
  [
    "Tell me about Sub Seven",
    "What projects are you working on?",
    "How did you get into design?",
    "What's your design philosophy?",
  ],
  // Mid conversation
  [
    "Tell me about United Masters",
    "What was Transient Labs like?",
    "How do you approach product thinking?",
    "What's your creative process?",
  ],
  // Later conversation
  [
    "What tools do you use?",
    "How does music influence your design?",
    "What's a project you're most proud of?",
    "Tell me about working remotely",
  ],
];

export function SuggestionChips({ onSelect, messageCount }: SuggestionChipsProps) {
  const suggestions = useMemo(() => {
    const poolIndex = Math.min(
      Math.floor(messageCount / 4),
      FOLLOW_UP_POOLS.length - 1
    );
    const pool = FOLLOW_UP_POOLS[poolIndex];
    // Pick 3 random suggestions from the pool
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 3);
  }, [messageCount]);

  return (
    <div className="flex flex-wrap justify-center gap-2 max-w-lg px-4 animate-fade-in">
      {suggestions.map((text) => (
        <button
          key={text}
          onClick={() => onSelect(text)}
          className="px-4 py-2 text-xs rounded-full chip-btn"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
