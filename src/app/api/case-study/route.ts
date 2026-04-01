import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";

export const dynamic = "force-dynamic";

const ALLOWED_SLUGS = [
  "transient-labs-the-lab",
  "united-masters-wallet",
  "united-masters-subscriptions",
];

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get("slug");

  if (!slug || !ALLOWED_SLUGS.includes(slug)) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }

  try {
    const filePath = join(process.cwd(), "knowledge", "projects", `${slug}.md`);
    const content = await readFile(filePath, "utf-8");

    // Strip frontmatter
    const stripped = content.replace(/^---[\s\S]*?---\s*/, "");

    return NextResponse.json({ content: stripped, slug });
  } catch {
    return NextResponse.json({ error: "Case study not found" }, { status: 404 });
  }
}
