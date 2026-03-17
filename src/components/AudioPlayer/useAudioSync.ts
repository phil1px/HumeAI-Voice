"use client";

import { useRef, useState, useCallback, useEffect } from "react";

interface AudioSyncState {
  isPlaying: boolean;
  currentTimeMs: number;
  play: (audioBase64: string) => void;
  stop: () => void;
}

/**
 * Hook that manages audio playback and exposes current time in ms
 * for syncing with the viseme player.
 */
export function useAudioSync(onEnded?: () => void): AudioSyncState {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);

  // Cleanup object URLs
  const cleanupUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  // Animation frame loop for smooth time tracking
  const updateTime = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      setCurrentTimeMs(audioRef.current.currentTime * 1000);
      rafRef.current = requestAnimationFrame(updateTime);
    }
  }, []);

  const play = useCallback(
    (audioBase64: string) => {
      // Clean up previous playback
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
      cleanupUrl();
      cancelAnimationFrame(rafRef.current);

      // Convert base64 to blob
      const binaryString = atob(audioBase64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "audio/mp3" });
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;

      // Create and play audio
      const audio = new Audio(url);
      audioRef.current = audio;

      audio.onplay = () => {
        setIsPlaying(true);
        setCurrentTimeMs(0);
        rafRef.current = requestAnimationFrame(updateTime);
      };

      audio.onended = () => {
        setIsPlaying(false);
        setCurrentTimeMs(0);
        cancelAnimationFrame(rafRef.current);
        onEnded?.();
      };

      audio.onerror = () => {
        setIsPlaying(false);
        cancelAnimationFrame(rafRef.current);
        console.error("Audio playback error");
      };

      audio.play().catch((err) => {
        console.error("Failed to play audio:", err);
        setIsPlaying(false);
      });
    },
    [cleanupUrl, updateTime, onEnded]
  );

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
    }
    cleanupUrl();
    cancelAnimationFrame(rafRef.current);
    setIsPlaying(false);
    setCurrentTimeMs(0);
  }, [cleanupUrl]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      cleanupUrl();
    };
  }, [cleanupUrl]);

  return { isPlaying, currentTimeMs, play, stop };
}
