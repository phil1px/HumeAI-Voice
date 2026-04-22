"use client";

import { useCallback } from "react";
import dynamic from "next/dynamic";
import { VoiceProvider, useVoice } from "@humeai/voice-react";
import type { VoiceContextType, CloseEvent as EviCloseEvent } from "@humeai/voice-react";

const VoiceChatInner = dynamic(
  () => import("./VoiceChat").then((m) => ({ default: m.VoiceChat })),
  { ssr: false }
);

interface VoiceChatProviderProps {
  accessToken: string | null;
}

/**
 * Always renders VoiceProvider (if token available) so VoiceChatInner
 * stays mounted with stable state. EVI only connects when user clicks Chat.
 * The SDK does NOT access mic until connect() is called.
 */
export function VoiceChatProvider({ accessToken }: VoiceChatProviderProps) {
  const handleError = useCallback((err: unknown) => {
    const e = err as { type?: string; reason?: string; message?: string };
    if (e.reason === "mic_permission_denied") {
      console.warn("[EVI] Mic permission denied — voice input won't work. Grant mic access in browser settings.");
      return;
    }
    console.error("[EVI] Error:", e.type ?? "unknown", e.reason ?? "", e.message ?? "");
  }, []);

  const handleOpen = useCallback(() => {
    console.log("[EVI] WebSocket OPEN — connection established ✓");
  }, []);

  const handleClose = useCallback((event: EviCloseEvent) => {
    console.warn("[EVI] WebSocket CLOSED — code:", event.code, "reason:", JSON.stringify(event.reason));
  }, []);

  const handleMessage = useCallback((msg: unknown) => {
    const m = msg as { type?: string };
    if (m.type === "user_message" || m.type === "assistant_message" || m.type === "user_interruption") {
      console.log("[EVI] Message:", m.type);
    }
  }, []);

  if (!accessToken) {
    return <VoiceChatInner voice={null} accessToken={null} />;
  }

  return (
    <VoiceProvider
      clearMessagesOnDisconnect
      onOpen={handleOpen}
      onError={handleError}
      onClose={handleClose}
      onMessage={handleMessage}
    >
      <VoiceBridge accessToken={accessToken} />
    </VoiceProvider>
  );
}

function VoiceBridge({ accessToken }: { accessToken: string }) {
  const voice = useVoice();
  return <VoiceChatInner voice={voice} accessToken={accessToken} />;
}

export type { VoiceContextType };
