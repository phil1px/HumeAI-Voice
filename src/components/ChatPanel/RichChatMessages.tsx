"use client";

import { useRef, useEffect } from "react";
import type { Message } from "@/hooks/useConversation";
import { AttachmentCard } from "./AttachmentCard";

interface RichChatMessagesProps {
  messages: Message[];
  isLoading: boolean;
  onOpenCaseStudy?: (slug: string, title: string) => void;
}

export function RichChatMessages({ messages, isLoading, onOpenCaseStudy }: RichChatMessagesProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto px-4 py-3 space-y-4 scrollbar-thin"
    >
      {messages.length === 0 && !isLoading && (
        <p className="text-white/30 text-sm text-center py-8">
          Conversation will appear here...
        </p>
      )}

      {messages.map((msg, i) => (
        <div
          key={i}
          className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
        >
          <div
            className={`max-w-[85%] ${
              msg.role === "user"
                ? "bg-white/[0.08] text-white/80 rounded-2xl rounded-br-sm px-4 py-2.5"
                : "text-white/90"
            }`}
          >
            <p className="text-sm leading-relaxed">{msg.content}</p>

            {msg.role === "assistant" && msg.attachments?.map((att, j) => (
              <AttachmentCard key={j} attachment={att} onOpenCaseStudy={onOpenCaseStudy} />
            ))}
          </div>
        </div>
      ))}

      {isLoading && (
        <div className="flex justify-start">
          <div className="flex items-center gap-1.5 py-2">
            <span className="w-1.5 h-1.5 bg-white/30 rounded-full animate-pulse" />
            <span className="w-1.5 h-1.5 bg-white/30 rounded-full animate-pulse [animation-delay:150ms]" />
            <span className="w-1.5 h-1.5 bg-white/30 rounded-full animate-pulse [animation-delay:300ms]" />
          </div>
        </div>
      )}
    </div>
  );
}
