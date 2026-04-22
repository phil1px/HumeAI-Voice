import { getAccessToken } from "@/lib/hume/getAccessToken";
import { NextResponse } from "next/server";

/**
 * Mints a fresh Hume access token on demand and returns the server-side
 * voice clone ID alongside it. Called client-side right before voice.connect()
 * so the token is never stale and the voiceId never leaks into the JS bundle.
 */
export async function GET() {
  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json({ error: "Failed to fetch Hume token" }, { status: 500 });
  }
  return NextResponse.json({
    token,
    voiceId: process.env.HUME_VOICE_ID?.trim() ?? null,
  });
}
