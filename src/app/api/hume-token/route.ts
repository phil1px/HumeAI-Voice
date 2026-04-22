import { getAccessToken } from "@/lib/hume/getAccessToken";
import { NextResponse } from "next/server";

/**
 * Lightweight endpoint that mints a fresh Hume access token on demand.
 * Called client-side right before voice.connect() so the token is never stale.
 */
export async function GET() {
  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json({ error: "Failed to fetch Hume token" }, { status: 500 });
  }
  return NextResponse.json({ token });
}
