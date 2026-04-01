"use client";

import type { VisemeFrame } from "@/lib/viseme/types";
import { SpriteHead } from "./SpriteHead";
import { useVisemePlayer } from "./useVisemePlayer";

interface DigitalTwinProps {
  visemeTrack: VisemeFrame[] | null;
  isPlaying: boolean;
  audioCurrentTimeMs: number;
  spriteSheetUrl: string;
  size?: number;
}

/**
 * Wrapper component for the digital twin head.
 * Combines the viseme player hook with the sprite renderer.
 */
export function DigitalTwin({
  visemeTrack,
  isPlaying,
  audioCurrentTimeMs,
  spriteSheetUrl,
  size = 300,
}: DigitalTwinProps) {
  const currentViseme = useVisemePlayer(
    visemeTrack,
    isPlaying,
    audioCurrentTimeMs
  );

  return (
    <div className="flex items-center justify-center">
      <div className="relative">
        <SpriteHead
          currentViseme={currentViseme}
          spriteSheetUrl={spriteSheetUrl}
          width={size}
          height={size}
        />
        {/* Subtle glow effect */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              "radial-gradient(circle, rgba(100, 200, 255, 0.05) 0%, transparent 70%)",
          }}
        />
      </div>
    </div>
  );
}
