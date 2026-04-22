import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            // Allow:
            //   - 'unsafe-eval'  → required by Hume SDK audio worklet execution
            //   - storage.googleapis.com → Hume SDK loads the audio worklet JS from GCS
            //   - wss://api.hume.ai → EVI WebSocket connection
            //   - blob:  → used internally by audio worklet / MediaRecorder
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://storage.googleapis.com",
              "script-src-elem 'self' 'unsafe-inline' https://storage.googleapis.com",
              "worker-src 'self' blob: https://storage.googleapis.com",
              "connect-src 'self' https://api.hume.ai wss://api.hume.ai https://storage.googleapis.com",
              "media-src 'self' blob: data:",
              "img-src 'self' data: blob:",
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self' data:",
              "frame-src 'none'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
