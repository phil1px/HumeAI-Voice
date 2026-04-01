import { useRef, useMemo } from "react";
import type { AudioAnalysis } from "@/components/AudioPlayer/useAudioSync";

/**
 * Adapts the Hume SDK's `fft: number[]` output to the
 * `AudioAnalysis` interface expected by AudioReactiveOverlay.
 *
 * SDK fft values are normalized 0–1 (linear amplitude per bin).
 */
export function useSDKAudioAnalysis(fft: number[]): AudioAnalysis {
  const fftRef = useRef<number[]>(fft);
  fftRef.current = fft;

  return useMemo<AudioAnalysis>(
    () => ({
      getAmplitude: () => {
        const data = fftRef.current;
        if (!data.length) return 0;
        const sum = data.reduce((a, b) => a + b, 0);
        return Math.min(sum / data.length, 1);
      },
      getFrequencyData: () => {
        const data = fftRef.current;
        const out = new Uint8Array(64);
        for (let i = 0; i < 64; i++) {
          out[i] = i < data.length ? Math.round(data[i] * 255) : 0;
        }
        return out;
      },
    }),
    []
  );
}
