import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const HUME_TTS_URL = "https://api.hume.ai/v0/tts";

export async function POST(req: Request) {
  try {
    const { text } = (await req.json()) as { text?: string };
    if (!text) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }

    const apiKey = process.env.HUME_API_KEY;
    const voiceId = process.env.HUME_VOICE_ID;

    if (!apiKey) {
      return NextResponse.json({ error: "No Hume API key configured" }, { status: 500 });
    }

    const cleanApiKey = apiKey.trim();
    if (!voiceId) {
      return NextResponse.json({ error: "No voice ID configured" }, { status: 500 });
    }

    const response = await fetch(HUME_TTS_URL, {
      method: "POST",
      headers: {
        "X-Hume-Api-Key": cleanApiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        utterances: [
          {
            text,
            voice: { id: voiceId.trim() },
          },
        ],
        format: { type: "mp3" },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("[TTS] Hume API error:", response.status, errText);
      return NextResponse.json({ error: "TTS API error" }, { status: 500 });
    }

    const data = await response.json();
    const generations = data.generations;

    if (!generations || generations.length === 0) {
      return NextResponse.json({ error: "No audio generated" }, { status: 500 });
    }

    return NextResponse.json({
      audio: generations[0].audio,
      format: "mp3",
    });
  } catch (err) {
    console.error("[TTS] Error:", err);
    return NextResponse.json(
      { error: "TTS synthesis failed" },
      { status: 500 }
    );
  }
}
