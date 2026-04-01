"use client";

import { useRef, useEffect, useCallback } from "react";
import type { AudioAnalysis } from "@/components/AudioPlayer/useAudioSync";

interface Particle {
  x: number;
  y: number;
  angle: number;
  radius: number;
  speed: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface AudioReactiveOverlayProps {
  analysis: AudioAnalysis;
  isPlaying: boolean;
  /** Chat state for idle pulse vs active effects */
  chatState: "idle" | "listening" | "thinking" | "speaking";
  size: number;
}

const PARTICLE_COUNT = 80;
const CYAN = { r: 100, g: 220, b: 255 };

export function AudioReactiveOverlay({
  analysis,
  isPlaying,
  chatState,
  size,
}: AudioReactiveOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number>(0);
  const timeRef = useRef(0);

  const initParticles = useCallback((s: number) => {
    const cx = s / 2;
    const cy = s / 2;
    const particles: Particle[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = s * 0.2 + Math.random() * s * 0.25;
      particles.push({
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        angle,
        radius,
        speed: 0.002 + Math.random() * 0.004,
        size: 1 + Math.random() * 2,
        alpha: 0.1 + Math.random() * 0.4,
        life: Math.random() * 1000,
        maxLife: 2000 + Math.random() * 3000,
      });
    }
    particlesRef.current = particles;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);

    initParticles(size);

    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      timeRef.current += dt;

      ctx.clearRect(0, 0, size, size);

      const amplitude = analysis.getAmplitude();
      const freqData = analysis.getFrequencyData();

      // Compute bass and treble energy
      const bassEnergy =
        freqData.slice(0, 8).reduce((a, b) => a + b, 0) / (8 * 255);
      const trebleEnergy =
        freqData.slice(32, 64).reduce((a, b) => a + b, 0) / (32 * 255);

      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = size * 0.38;

      // Idle breathing pulse when not speaking
      const idlePulse =
        chatState !== "speaking"
          ? 0.03 + 0.02 * Math.sin(timeRef.current * 0.001)
          : 0;

      const effectiveAmplitude = isPlaying ? amplitude : idlePulse;

      // === Glow ring ===
      const glowRadius = baseRadius + effectiveAmplitude * size * 0.08;
      const glowAlpha = 0.04 + effectiveAmplitude * 0.15;

      // Outer glow
      const glowGrad = ctx.createRadialGradient(
        cx, cy, glowRadius * 0.85,
        cx, cy, glowRadius * 1.2
      );
      glowGrad.addColorStop(0, `rgba(${CYAN.r}, ${CYAN.g}, ${CYAN.b}, ${glowAlpha})`);
      glowGrad.addColorStop(1, "rgba(100, 220, 255, 0)");
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, size, size);

      // Inner glow (stronger when speaking)
      const innerAlpha = 0.02 + effectiveAmplitude * 0.08;
      const innerGrad = ctx.createRadialGradient(
        cx, cy, 0,
        cx, cy, baseRadius * 0.7
      );
      innerGrad.addColorStop(0, `rgba(${CYAN.r}, ${CYAN.g}, ${CYAN.b}, ${innerAlpha})`);
      innerGrad.addColorStop(1, "rgba(100, 220, 255, 0)");
      ctx.fillStyle = innerGrad;
      ctx.fillRect(0, 0, size, size);

      // === Particles ===
      const particles = particlesRef.current;
      const speedMultiplier = isPlaying ? 1 + amplitude * 4 : 0.5;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life += dt;

        // Respawn when life expires
        if (p.life > p.maxLife) {
          p.life = 0;
          p.angle = Math.random() * Math.PI * 2;
          p.radius = size * 0.2 + Math.random() * size * 0.25;
          p.speed = 0.002 + Math.random() * 0.004;
          p.alpha = 0.1 + Math.random() * 0.4;
          p.maxLife = 2000 + Math.random() * 3000;
        }

        // Orbit
        p.angle += p.speed * speedMultiplier;

        // Audio-reactive radius wobble
        const radiusWobble = isPlaying ? bassEnergy * size * 0.05 : 0;
        const r = p.radius + radiusWobble * Math.sin(p.life * 0.003);

        p.x = cx + Math.cos(p.angle) * r;
        p.y = cy + Math.sin(p.angle) * r;

        // Fade in/out based on life
        const lifeRatio = p.life / p.maxLife;
        const lifeFade =
          lifeRatio < 0.1
            ? lifeRatio / 0.1
            : lifeRatio > 0.8
              ? (1 - lifeRatio) / 0.2
              : 1;

        const particleAlpha = p.alpha * lifeFade * (0.5 + effectiveAmplitude * 0.5);
        const particleSize = p.size * (1 + effectiveAmplitude * 0.5);

        ctx.beginPath();
        ctx.arc(p.x, p.y, particleSize, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${CYAN.r}, ${CYAN.g}, ${CYAN.b}, ${particleAlpha})`;
        ctx.fill();
      }

      // === Scanlines ===
      const scanAlpha = 0.015 + effectiveAmplitude * 0.03;
      const scanOffset = (timeRef.current * 0.03) % 6;
      ctx.strokeStyle = `rgba(${CYAN.r}, ${CYAN.g}, ${CYAN.b}, ${scanAlpha})`;
      ctx.lineWidth = 0.5;

      // Only draw scanlines within a circular mask region
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.clip();

      for (let y = scanOffset; y < size; y += 6) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
      ctx.restore();

      // === Frequency ring (subtle) ===
      if (isPlaying && amplitude > 0.05) {
        const ringRadius = baseRadius * 1.05;
        const binCount = Math.min(freqData.length, 32);
        ctx.beginPath();
        for (let i = 0; i <= binCount; i++) {
          const a = (i / binCount) * Math.PI * 2 - Math.PI / 2;
          const val = freqData[i % binCount] / 255;
          const r2 = ringRadius + val * size * 0.04;
          const px = cx + Math.cos(a) * r2;
          const py = cy + Math.sin(a) * r2;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${CYAN.r}, ${CYAN.g}, ${CYAN.b}, ${0.06 + trebleEnergy * 0.1})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [size, analysis, isPlaying, chatState, initParticles]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none"
      style={{
        width: size,
        height: size,
        mixBlendMode: "screen",
      }}
    />
  );
}
