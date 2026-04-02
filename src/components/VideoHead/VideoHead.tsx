"use client";

import { useRef, useEffect, useState, useCallback } from "react";

/** The video clips available for the digital twin */
export type VideoClip =
  | "idle"
  | "talking-neutral"
  | "talking-excited"
  | "thinking"
  | "smile"
  | "laughing"
  | "scene-farming"
  | "scene-horror";

interface VideoHeadProps {
  /** Which clip should be playing */
  activeClip: VideoClip;
  /** Size of the video display (width & height in px) */
  size?: number;
  /** Playback rate for both video layers (default 1.0). Synced to speech pace. */
  playbackRate?: number;
  /** Optional overlay (e.g., audio-reactive effects) rendered on top */
  children?: React.ReactNode;
}

const CLIP_PATHS: Record<VideoClip, string> = {
  idle: "/videos/idle.MP4",
  "talking-neutral": "/videos/talking-neutral.MP4",
  "talking-excited": "/videos/talking-excited.MP4",
  thinking: "/videos/thinking.MP4",
  smile: "/videos/smile.MP4",
  laughing: "/videos/laughing.MP4",
  "scene-farming": "/videos/farming.MP4",
  "scene-horror": "/videos/horror.MP4",
};

/**
 * Safely play a video element, ignoring AbortError from interrupted plays.
 */
function safePlay(video: HTMLVideoElement) {
  const p = video.play();
  if (p && typeof p.catch === "function") {
    p.catch((err) => {
      // AbortError is normal when a play() is interrupted by a new source load
      if (err.name !== "AbortError") {
        console.error("Video play error:", err);
      }
    });
  }
}

/**
 * VideoHead renders pre-recorded video loops of the wireframe talking head.
 * It crossfades between clips when the active clip changes.
 *
 * Uses two stacked <video> elements — the outgoing clip fades out while
 * the incoming clip fades in, giving a smooth ~400ms blend.
 */
export function VideoHead({ activeClip, size = 480, playbackRate, children }: VideoHeadProps) {
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);

  // Track which layer ("A" or "B") is currently the foreground
  const [foreground, setForeground] = useState<"A" | "B">("A");
  const [clipA, setClipA] = useState<VideoClip>(activeClip);
  const [clipB, setClipB] = useState<VideoClip>(activeClip);

  const prevClipRef = useRef<VideoClip>(activeClip);
  const FADE_MS = 200;

  const startCrossfade = useCallback(
    (newClip: VideoClip) => {
      if (foreground === "A") {
        // B becomes foreground
        setClipB(newClip);
        setForeground("B");
      } else {
        // A becomes foreground
        setClipA(newClip);
        setForeground("A");
      }
    },
    [foreground]
  );

  // When clipA src changes, wait for it to load then play
  useEffect(() => {
    const video = videoARef.current;
    if (!video) return;

    const handleCanPlay = () => {
      video.currentTime = 0;
      safePlay(video);
    };

    // If already loaded enough, play immediately
    if (video.readyState >= 3) {
      handleCanPlay();
    } else {
      video.addEventListener("canplay", handleCanPlay, { once: true });
    }

    return () => {
      video.removeEventListener("canplay", handleCanPlay);
    };
  }, [clipA]);

  // When clipB src changes, wait for it to load then play
  useEffect(() => {
    const video = videoBRef.current;
    if (!video) return;

    const handleCanPlay = () => {
      video.currentTime = 0;
      safePlay(video);
    };

    if (video.readyState >= 3) {
      handleCanPlay();
    } else {
      video.addEventListener("canplay", handleCanPlay, { once: true });
    }

    return () => {
      video.removeEventListener("canplay", handleCanPlay);
    };
  }, [clipB]);

  // When activeClip changes, trigger crossfade
  useEffect(() => {
    if (activeClip !== prevClipRef.current) {
      prevClipRef.current = activeClip;
      startCrossfade(activeClip);
    }
  }, [activeClip, startCrossfade]);

  // Apply playback rate to both layers whenever it changes
  useEffect(() => {
    const rate = playbackRate ?? 1.0;
    if (videoARef.current) videoARef.current.playbackRate = rate;
    if (videoBRef.current) videoBRef.current.playbackRate = rate;
  }, [playbackRate]);

  // Auto-play on mount
  useEffect(() => {
    const video = videoARef.current;
    if (video) {
      safePlay(video);
    }
  }, []);

  const sharedStyle: React.CSSProperties = {
    width: size,
    height: size,
    objectFit: "cover",
    position: "absolute",
    top: 0,
    left: 0,
    transition: `opacity ${FADE_MS}ms ease-in-out`,
  };

  return (
    <div
      className="video-blend relative overflow-hidden rounded-full"
      style={{ width: size, height: size }}
      aria-label="Clint's digital twin avatar"
    >
      {/* Layer A */}
      <video
        ref={videoARef}
        src={CLIP_PATHS[clipA]}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        style={{
          ...sharedStyle,
          opacity: foreground === "A" ? 1 : 0,
          zIndex: foreground === "A" ? 2 : 1,
        }}
      />

      {/* Layer B */}
      <video
        ref={videoBRef}
        src={CLIP_PATHS[clipB]}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        style={{
          ...sharedStyle,
          opacity: foreground === "B" ? 1 : 0,
          zIndex: foreground === "B" ? 2 : 1,
        }}
      />

      {/* Audio-reactive overlay layer */}
      {children && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ zIndex: 3 }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
