"use client";

import { useState, useCallback, useEffect } from "react";
import { DigitalTwin } from "@/components/DigitalTwin/DigitalTwin";
import { useAudioSync } from "@/components/AudioPlayer/useAudioSync";
import { useConversation } from "@/hooks/useConversation";
import { useChatState } from "./useChatState";
import { ChatMessages } from "./ChatMessages";
import { ChatInput } from "./ChatInput";

interface ChatWidgetProps {
  spriteSheetUrl: string;
}

export function ChatWidget({ spriteSheetUrl }: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { state, startListening, startThinking, startSpeaking, goIdle } =
    useChatState();
  const { messages, isLoading, lastResponse, sendMessage } = useConversation();

  const audioSync = useAudioSync(() => {
    // Audio ended → return to idle
    goIdle();
  });

  // When a new response arrives with audio, start speaking
  useEffect(() => {
    if (lastResponse?.audio && !isLoading) {
      startSpeaking();
      audioSync.play(lastResponse.audio.data_base64);
    } else if (lastResponse && !lastResponse.audio && !isLoading) {
      // No audio, just go idle after response
      goIdle();
    }
  }, [lastResponse, isLoading, startSpeaking, goIdle, audioSync]);

  const handleSend = useCallback(
    async (text: string) => {
      startThinking();
      await sendMessage(text);
    },
    [startThinking, sendMessage]
  );

  const handleFocus = useCallback(() => {
    if (state === "idle") {
      startListening();
    }
  }, [state, startListening]);

  return (
    <>
      {/* Toggle button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 rounded-full p-4 text-white transition-all hover:scale-105"
          aria-label="Open chat with Clint's digital twin"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </button>
      )}

      {/* Chat panel */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-[380px] max-h-[700px] bg-black/80 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div>
              <h2 className="text-sm font-medium text-white">
                Clint&apos;s Digital Twin
              </h2>
              <p className="text-xs text-white/40">AI-powered portfolio assistant</p>
            </div>
            <button
              onClick={() => {
                setIsOpen(false);
                audioSync.stop();
                goIdle();
              }}
              className="text-white/40 hover:text-white transition-colors"
              aria-label="Close chat"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Avatar */}
          <div className="py-4 border-b border-white/5">
            <DigitalTwin
              visemeTrack={lastResponse?.viseme_track ?? null}
              isPlaying={audioSync.isPlaying}
              audioCurrentTimeMs={audioSync.currentTimeMs}
              spriteSheetUrl={spriteSheetUrl}
            />
            {/* State indicator */}
            <div className="text-center mt-2">
              <span className="text-xs text-white/30">
                {state === "thinking" && "Thinking..."}
                {state === "speaking" && "Speaking..."}
                {state === "listening" && "Listening..."}
                {state === "idle" && ""}
              </span>
            </div>
          </div>

          {/* Messages */}
          <ChatMessages messages={messages} isLoading={isLoading} />

          {/* Input */}
          <ChatInput
            onSend={handleSend}
            onFocus={handleFocus}
            disabled={isLoading || state === "speaking"}
          />
        </div>
      )}
    </>
  );
}
