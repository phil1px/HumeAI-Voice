"use client";

import { useEffect, useRef } from "react";

interface WaveformProps {
  isActive: boolean;
}

/**
 * Animated audio waveform visualization.
 * Renders colorful bars that animate when active.
 */
export function Waveform({ isActive }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const phaseRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const BAR_COUNT = 32;
    const BAR_WIDTH = 2;
    const GAP = 1;
    const HEIGHT = 28;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (isActive) {
        phaseRef.current += 0.06;
      }

      for (let i = 0; i < BAR_COUNT; i++) {
        const t = i / BAR_COUNT;

        // Wave amplitude
        let amplitude: number;
        if (isActive) {
          amplitude =
            0.3 +
            0.7 *
              Math.abs(
                Math.sin(phaseRef.current + t * Math.PI * 3) *
                  Math.cos(phaseRef.current * 0.7 + t * Math.PI * 2)
              );
        } else {
          // Minimal idle state
          amplitude = 0.05 + 0.03 * Math.sin(phaseRef.current * 0.5 + t * Math.PI * 2);
          phaseRef.current += 0.0002;
        }

        const barHeight = Math.max(2, amplitude * HEIGHT);
        const x = i * (BAR_WIDTH + GAP);
        const y = (HEIGHT - barHeight) / 2;

        // Color gradient: purple -> cyan -> magenta
        const hue = 260 + t * 120;
        const alpha = isActive ? 0.7 + amplitude * 0.3 : 0.25;
        ctx.fillStyle = `hsla(${hue}, 80%, 65%, ${alpha})`;
        ctx.fillRect(x, y, BAR_WIDTH, barHeight);
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(rafRef.current);
  }, [isActive]);

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={28}
      style={{ width: 96, height: 28 }}
      className="opacity-80"
    />
  );
}
