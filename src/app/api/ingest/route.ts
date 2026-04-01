import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Protected admin endpoint to trigger knowledge base re-ingestion.
 * Requires X-Admin-Key header matching ADMIN_KEY env var.
 *
 * In production, you'd call the ingestion logic directly here.
 * For MVP, this serves as a placeholder — use `npm run ingest` locally.
 */
export async function POST(request: NextRequest) {
  const adminKey = request.headers.get("x-admin-key");

  if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // TODO: In v2, run ingestion logic inline instead of requiring CLI
  return NextResponse.json({
    message:
      "Ingestion endpoint acknowledged. For MVP, run `npm run ingest` locally.",
  });
}
