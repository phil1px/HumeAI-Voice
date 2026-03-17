import { HumeClient } from "hume";

let humeClient: HumeClient | null = null;

function getHumeClient(): HumeClient {
  if (!humeClient) {
    humeClient = new HumeClient({ apiKey: process.env.HUME_API_KEY! });
  }
  return humeClient;
}

export interface SynthesisResult {
  audioBase64: string;
  durationMs: number;
}

/**
 * Synthesize speech from text using Hume AI TTS with the cloned voice.
 * Returns base64-encoded audio and estimated duration.
 */
export async function synthesizeSpeech(
  text: string
): Promise<SynthesisResult | null> {
  const voiceId = process.env.HUME_VOICE_ID;
  if (!voiceId) {
    console.warn("HUME_VOICE_ID not set, skipping TTS");
    return null;
  }

  try {
    const client = getHumeClient();
    const response = await client.tts.synthesizeJson({
      utterances: [
        {
          text,
          voice: { id: voiceId },
        },
      ],
    });

    // The Hume SDK returns generations with audio data
    const generation = response.generations?.[0];
    if (!generation?.audio) {
      console.error("No audio in Hume response");
      return null;
    }

    // Estimate duration from base64 audio length
    // Rough estimate: base64 length * 0.75 = bytes, mp3 at 128kbps = 16000 bytes/sec
    const audioBytes = generation.audio.length * 0.75;
    const estimatedDurationMs = Math.round((audioBytes / 16000) * 1000);

    return {
      audioBase64: generation.audio,
      durationMs: estimatedDurationMs,
    };
  } catch (error) {
    console.error("Hume TTS error:", error);
    return null;
  }
}
