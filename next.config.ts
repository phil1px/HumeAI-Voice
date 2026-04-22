import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            // Permissive policy that keeps the app fully functional:
            //   - unsafe-eval  → Hume SDK audio worklet needs it
            //   - https: wss:  → allows all HTTPS + WSS (proxy, Hume, Supabase, etc.)
            //   - blob: data:  → MediaRecorder, audio worklet, TTS audio
            //   - storage.googleapis.com → Hume SDK loads audio-worklet.js from GCS
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://storage.googleapis.com blob:",
              "script-src-elem 'self' 'unsafe-inline' https://storage.googleapis.com",
              "worker-src 'self' blob: https://storage.googleapis.com",
              "connect-src 'self' https: wss: blob:",
              "media-src 'self' blob: data: https:",
              "img-src 'self' data: blob: https:",
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self' data:",
              "frame-src https://www.youtube.com",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
