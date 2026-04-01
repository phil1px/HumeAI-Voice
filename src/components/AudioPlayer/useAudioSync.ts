"use client";

import { useRef, useState, useCallback, useEffect } from "react";

export interface AudioAnalysis {
  /** Normalized amplitude 0-1 */
  getAmplitude: () => number;
  /** Raw frequency data (Uint8Array of 64 bins) */
  getFrequencyData: () => Uint8Array<ArrayBuffer>;
}

interface AudioSyncState {
  isPlaying: boolean;
  currentTimeMs: number;
  play: (audioBase64: string) => void;
  stop: () => void;
  /** Call on user gesture to unlock audio playback */
  unlock: () => void;
  /** Audio analysis for reactive effects */
  analysis: AudioAnalysis;
}

/**
 * Hook that manages audio playback and exposes current time in ms
 * for syncing with the viseme player, plus an AnalyserNode for
 * audio-reactive visual effects.
 */
export function useAudioSync(onEnded?: () => void): AudioSyncState {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);
  const genRef = useRef(0); // generation counter to ignore stale plays
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  // Web Audio API for analysis
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const freqDataRef = useRef(new Uint8Array(64));

  const getOrCreateAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 128; // 64 frequency bins
      analyser.smoothingTimeConstant = 0.8;
      analyser.connect(audioCtxRef.current.destination);
      analyserRef.current = analyser;
      freqDataRef.current = new Uint8Array(analyser.frequencyBinCount);
    }
    return { ctx: audioCtxRef.current, analyser: analyserRef.current! };
  }, []);

  const connectSource = useCallback(
    (audio: HTMLAudioElement) => {
      const { ctx, analyser } = getOrCreateAudioContext();
      // Disconnect old source if any
      if (sourceRef.current) {
        try { sourceRef.current.disconnect(); } catch {}
        sourceRef.current = null;
      }
      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      sourceRef.current = source;
      // Resume context if suspended (autoplay policy)
      if (ctx.state === "suspended") ctx.resume();
    },
    [getOrCreateAudioContext]
  );

  const analysis: AudioAnalysis = {
    getAmplitude: () => {
      const analyser = analyserRef.current;
      if (!analyser) return 0;
      analyser.getByteFrequencyData(freqDataRef.current);
      let sum = 0;
      for (let i = 0; i < freqDataRef.current.length; i++) {
        sum += freqDataRef.current[i];
      }
      return sum / (freqDataRef.current.length * 255);
    },
    getFrequencyData: () => {
      const analyser = analyserRef.current;
      if (analyser) {
        analyser.getByteFrequencyData(freqDataRef.current);
      }
      return freqDataRef.current;
    },
  };

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);

  const cleanupUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const updateTime = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      setCurrentTimeMs(audioRef.current.currentTime * 1000);
      rafRef.current = requestAnimationFrame(updateTime);
    }
  }, []);

  const unlock = useCallback(() => {
    const audio = new Audio();
    audio.src =
      "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
    audio.volume = 0;
    audio.play().then(() => audio.pause()).catch(() => {});
  }, []);

  const play = useCallback(
    (audioBase64: string) => {
      // Bump generation — any in-flight play from a previous call is stale
      const gen = ++genRef.current;

      // Tear down previous audio element completely
      if (audioRef.current) {
        const old = audioRef.current;
        old.onplay = null;
        old.onended = null;
        old.onerror = null;
        old.oncanplaythrough = null;
        old.pause();
        old.removeAttribute("src");
        old.load();
        audioRef.current = null;
      }
      cleanupUrl();
      cancelAnimationFrame(rafRef.current);

      // Decode base64 to blob URL
      const bin = atob(audioBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "audio/mp3" })
      );
      objectUrlRef.current = url;

      // Create fresh element
      const audio = new Audio();
      audio.preload = "auto";
      audio.crossOrigin = "anonymous";
      audio.src = url;
      audioRef.current = audio;

      // Connect to Web Audio analyser for reactive effects
      connectSource(audio);

      audio.onplay = () => {
        if (genRef.current !== gen) return;
        setIsPlaying(true);
        setCurrentTimeMs(0);
        rafRef.current = requestAnimationFrame(updateTime);
      };

      audio.onended = () => {
        if (genRef.current !== gen) return;
        setIsPlaying(false);
        setCurrentTimeMs(0);
        cancelAnimationFrame(rafRef.current);
        onEndedRef.current?.();
      };

      audio.onerror = () => {
        if (genRef.current !== gen) return;
        setIsPlaying(false);
        cancelAnimationFrame(rafRef.current);
      };

      const tryPlay = () => {
        // Bail if a newer play() call already replaced us
        if (genRef.current !== gen) return;
        audio.play().catch((err: Error) => {
          if (err.name === "AbortError") return; // interrupted by newer call, fine
          console.error("Audio play failed:", err.message);
          if (genRef.current === gen) setIsPlaying(false);
        });
      };

      if (audio.readyState >= 3) {
        tryPlay();
      } else {
        audio.oncanplaythrough = () => {
          audio.oncanplaythrough = null;
          tryPlay();
        };
        audio.load();
      }
    },
    [cleanupUrl, updateTime, connectSource]
  );

  const stop = useCallback(() => {
    genRef.current++;
    if (audioRef.current) {
      const a = audioRef.current;
      a.onplay = null;
      a.onended = null;
      a.onerror = null;
      a.oncanplaythrough = null;
      a.pause();
      a.removeAttribute("src");
      a.load();
      audioRef.current = null;
    }
    cleanupUrl();
    cancelAnimationFrame(rafRef.current);
    setIsPlaying(false);
    setCurrentTimeMs(0);
  }, [cleanupUrl]);

  useEffect(() => {
    return () => {
      genRef.current++;
      cancelAnimationFrame(rafRef.current);
      if (audioRef.current) audioRef.current.pause();
      cleanupUrl();
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [cleanupUrl]);

  return { isPlaying, currentTimeMs, play, stop, unlock, analysis };
}
