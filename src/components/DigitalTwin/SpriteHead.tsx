"use client";

import { useRef, useEffect, useCallback } from "react";
import type { VisemeKey } from "@/lib/viseme/types";
import { SPRITE_MAP, SHEET_COLS, SHEET_ROWS } from "./spriteMap";

interface SpriteHeadProps {
  currentViseme: VisemeKey;
  spriteSheetUrl: string;
  width?: number;
  height?: number;
}

/**
 * Renders the wireframe head sprite sheet on a canvas.
 * Displays the frame corresponding to the current viseme key.
 * Uses plain Canvas 2D (no PixiJS dependency for simpler initial setup).
 */
export function SpriteHead({
  currentViseme,
  spriteSheetUrl,
  width = 300,
  height = 300,
}: SpriteHeadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const loadedRef = useRef(false);

  const drawFrame = useCallback(
    (viseme: VisemeKey) => {
      const canvas = canvasRef.current;
      const img = imageRef.current;
      if (!canvas || !img || !loadedRef.current) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const frame = SPRITE_MAP[viseme] ?? SPRITE_MAP.NEUTRAL;
      const frameWidth = img.naturalWidth / SHEET_COLS;
      const frameHeight = img.naturalHeight / SHEET_ROWS;

      // Crop off the bottom ~15% of each frame to hide baked-in text labels
      const cropRatio = 0.85;
      const srcHeight = frameHeight * cropRatio;

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(
        img,
        frame.col * frameWidth,
        frame.row * frameHeight,
        frameWidth,
        srcHeight,
        0,
        0,
        width,
        height
      );
    },
    [width, height]
  );

  // Load sprite sheet image
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageRef.current = img;
      loadedRef.current = true;
      drawFrame("NEUTRAL");
    };
    img.src = spriteSheetUrl;
    imageRef.current = img;

    return () => {
      loadedRef.current = false;
    };
  }, [spriteSheetUrl, drawFrame]);

  // Update frame when viseme changes
  useEffect(() => {
    drawFrame(currentViseme);
  }, [currentViseme, drawFrame]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ width, height }}
      aria-label="Clint's digital twin avatar"
    />
  );
}
