"use client";

import { useState, useCallback, useRef } from "react";
import type { ConversationResponse, Attachment } from "@/lib/schemas/response";

export interface Message {
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
}

interface ConversationState {
  messages: Message[];
  isLoading: boolean;
  lastResponse: ConversationResponse | null;
  sendMessage: (text: string) => Promise<void>;
  resetConversation: () => void;
}

const PROXY_URL = process.env.NEXT_PUBLIC_PROXY_URL ?? "";

/**
 * Get or create a persistent user ID stored in localStorage.
 * This survives across sessions so Supermemory can recognize returning visitors.
 */
function getOrCreateUserId(): string {
  if (typeof window === "undefined") return "anonymous";
  const KEY = "clintos-user-id";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = `user-${crypto.randomUUID()}`;
    localStorage.setItem(KEY, id);
  }
  return id;
}

/**
 * Hook that manages conversation state and API calls.
 * Text fallback path: sends to Railway proxy /text-chat.
 * Voice path: messages are injected externally via addMessage().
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

        const payload = JSON.stringify({
          message: text,
          session_id: sessionIdRef.current,
          user_id: getOrCreateUserId(),
          history,
        });

        // Retry up to 2 times on 500 errors
        // Use proxy /text-chat if configured, fall back to local API route
        const endpoint = PROXY_URL
          ? `${PROXY_URL}/text-chat`
          : "/api/ask-clint";

        let res: Response | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
          });
          if (res.ok || res.status !== 500) break;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }

        if (!res!.ok) {
          const error = await res!.json().catch(() => ({}));
          throw new Error(
            error.error ?? `Request failed with status ${res!.status}`
          );
        }

        const data: ConversationResponse = await res!.json();

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.reply_text,
            ...(data.attachments?.length ? { attachments: data.attachments } : {}),
          },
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

  const resetConversation = useCallback(() => {
    setMessages([]);
    setLastResponse(null);
    sessionIdRef.current = generateSessionId();
  }, []);

  return { messages, isLoading, lastResponse, sendMessage, resetConversation };
}

function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
