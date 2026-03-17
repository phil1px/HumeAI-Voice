"use client";

import { useCallback, useRef, useMemo } from "react";
import type { VisemeFrame, VisemeKey } from "@/lib/viseme/types";

/**
 * Hook that maps a viseme track + current audio time to the active viseme key.
 * Uses a precomputed cumulative timeline for efficient lookup.
 */
export function useVisemePlayer(
  track: VisemeFrame[] | null,
  isPlaying: boolean,
  audioCurrentTimeMs: number
): VisemeKey {
  const lastIndex = useRef(0);

  // Precompute cumulative start times for each frame
  const timeline = useMemo(() => {
    if (!track || track.length === 0) return [];

    const times: number[] = [];
    let cumulative = 0;
    for (const frame of track) {
      times.push(cumulative);
      cumulative += frame.duration_ms;
    }
    return times;
  }, [track]);

  // Find the current frame via binary search (with hint from last position)
  const findFrame = useCallback(
    (timeMs: number): number => {
      if (timeline.length === 0) return -1;

      // Start from last known position (sequential access optimization)
      let idx = lastIndex.current;
      if (idx >= timeline.length) idx = 0;

      // Check if we're still in the same frame
      if (
        idx < timeline.length &&
        timeline[idx] <= timeMs &&
        (idx + 1 >= timeline.length || timeline[idx + 1] > timeMs)
      ) {
        return idx;
      }

      // Binary search
      let lo = 0;
      let hi = timeline.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (timeline[mid] <= timeMs) {
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return hi;
    },
    [timeline]
  );

  if (!isPlaying || !track || track.length === 0) {
    return "NEUTRAL";
  }

  const frameIndex = findFrame(audioCurrentTimeMs);
  if (frameIndex < 0 || frameIndex >= track.length) {
    return "NEUTRAL";
  }

  lastIndex.current = frameIndex;
  return track[frameIndex].key;
}
