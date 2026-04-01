"use client";

import { useCallback } from "react";

interface ResponseMetadata {
  tone: string;
  scene: string | null;
  attachments: Array<{
    type: string;
    url: string;
    title?: string;
    description?: string;
  }>;
  safety_flag: boolean;
  timestamp: number;
}

interface UIAction {
  action: string;
  target: string | null;
  timestamp: number;
}

interface PendingActionsResponse {
  metadata: ResponseMetadata | null;
  actions: UIAction[];
}

/**
 * Hook for polling the Railway proxy for pending response metadata and UI actions.
 * Called after each assistant_message from EVI to get tone/scene for video clip selection.
 */
export function usePendingActions(proxyUrl: string) {
  /**
   * Poll the proxy for pending metadata + actions for this session.
   * Consumes on read (data is cleared server-side after retrieval).
   */
  const poll = useCallback(
    async (sessionId: string): Promise<PendingActionsResponse> => {
      try {
        const res = await fetch(
          `${proxyUrl}/pending-actions/${encodeURIComponent(sessionId)}`
        );
        if (!res.ok) {
          console.warn("Pending actions poll failed:", res.status);
          return { metadata: null, actions: [] };
        }
        return (await res.json()) as PendingActionsResponse;
      } catch (err) {
        console.warn("Pending actions poll error:", err);
        return { metadata: null, actions: [] };
      }
    },
    [proxyUrl]
  );

  return { poll };
}
