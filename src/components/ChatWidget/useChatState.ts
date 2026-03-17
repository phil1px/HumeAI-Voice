"use client";

import { useState, useCallback } from "react";

export type ChatState = "idle" | "listening" | "thinking" | "speaking";

/**
 * State machine for the digital twin's visual state.
 *
 * IDLE -> LISTENING (user focuses input)
 * LISTENING -> THINKING (user sends message)
 * THINKING -> SPEAKING (API response + audio ready)
 * SPEAKING -> IDLE (audio playback ends)
 */
export function useChatState() {
  const [state, setState] = useState<ChatState>("idle");

  const startListening = useCallback(() => setState("listening"), []);
  const startThinking = useCallback(() => setState("thinking"), []);
  const startSpeaking = useCallback(() => setState("speaking"), []);
  const goIdle = useCallback(() => setState("idle"), []);

  return {
    state,
    startListening,
    startThinking,
    startSpeaking,
    goIdle,
  };
}
