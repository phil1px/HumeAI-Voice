"use client";

import { useState, useCallback, useRef } from "react";
import type { ConversationResponse } from "@/lib/schemas/response";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ConversationState {
  messages: Message[];
  isLoading: boolean;
  lastResponse: ConversationResponse | null;
  sendMessage: (text: string) => Promise<void>;
}

/**
 * Hook that manages conversation state and API calls to /api/ask-clint.
 */
export function useConversation(): ConversationState {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [lastResponse, setLastResponse] =
    useState<ConversationResponse | null>(null);
  const sessionIdRef = useRef<string>(generateSessionId());

  const sendMessage = useCallback(
    async (text: string) => {
      const userMessage: Message = { role: "user", content: text };
      setMessages((prev) => [...prev, userMessage]);
      setIsLoading(true);
      setLastResponse(null);

      try {
        // Send last 6 messages as history context
        const history = [...messages, userMessage].slice(-6);

        const res = await fetch("/api/ask-clint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            session_id: sessionIdRef.current,
            history,
          }),
        });

        if (!res.ok) {
          const error = await res.json().catch(() => ({}));
          throw new Error(
            error.error ?? `Request failed with status ${res.status}`
          );
        }

        const data: ConversationResponse = await res.json();

        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.reply_text },
        ]);
        setLastResponse(data);
      } catch (error) {
        console.error("Conversation error:", error);
        const fallback =
          "I'm having a bit of trouble right now. Try asking me again in a moment.";
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: fallback },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [messages]
  );

  return { messages, isLoading, lastResponse, sendMessage };
}

function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
