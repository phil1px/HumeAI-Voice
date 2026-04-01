/**
 * Migrate knowledge base markdown files to Supermemory.
 *
 * Usage:
 *   SUPERMEMORY_API_KEY=sm_... npx tsx proxy/scripts/migrate-knowledge.ts
 *
 * This reads all knowledge/*.md and knowledge/projects/*.md files,
 * chunks them using the same chunker as the Supabase ingest, then
 * uploads each chunk to Supermemory with containerTag "clintos-knowledge".
 */

import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative, dirname } from "path";
import { fileURLToPath } from "url";
import matter from "gray-matter";
import Supermemory from "supermemory";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const KNOWLEDGE_DIR = join(__dirname, "../../knowledge");
const CONTAINER_TAG = "clintos-knowledge";
const MAX_CHUNK_SIZE = 800;
const OVERLAP = 100;

interface Chunk {
  content: string;
  metadata: {
    type: string;
    tags: string[];
    heading: string;
    source_file: string;
  };
}

function getAllMarkdownFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...getAllMarkdownFiles(full));
    } else if (entry.endsWith(".md") && !entry.includes("template")) {
      files.push(full);
    }
  }
  return files;
}

function splitByHeadings(content: string): string[] {
  return content.split(/(?=^## )/m).filter((p) => p.trim().length > 0);
}

function extractHeading(section: string): string {
  const match = section.match(/^#{1,3}\s+(.+)$/m);
  return match ? match[1].trim() : "Introduction";
}

function splitWithOverlap(text: string, maxSize: number, overlap: number): string[] {
  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (current.length + para.length + 2 > maxSize && current.length > 0) {
      chunks.push(current.trim());
      const tail = current.slice(-overlap);
      current = tail + "\n\n" + para;
    } else {
      current = current ? current + "\n\n" + para : para;
    }
  }
  if (current.trim().length > 0) chunks.push(current.trim());
  return chunks;
}

function chunkMarkdown(fileContent: string, sourceFile: string): Chunk[] {
  const { data: frontmatter, content } = matter(fileContent);
  const baseMeta = {
    type: (frontmatter.type as string) || "unknown",
    tags: (frontmatter.tags as string[]) || [],
    source_file: sourceFile,
  };

  const sections = splitByHeadings(content);
  const chunks: Chunk[] = [];

  for (const section of sections) {
    const heading = extractHeading(section);
    const text = section.trim();
    if (!text) continue;

    // Strip HTML comments and heading-only sections
    const stripped = text.replace(/^#{1,6}\s+.+$/gm, "").replace(/<!--[\s\S]*?-->/g, "").trim();
    if (!stripped) continue;

    if (text.length <= MAX_CHUNK_SIZE) {
      chunks.push({ content: text, metadata: { ...baseMeta, heading } });
    } else {
      for (const sub of splitWithOverlap(text, MAX_CHUNK_SIZE, OVERLAP)) {
        chunks.push({ content: sub, metadata: { ...baseMeta, heading } });
      }
    }
  }

  return chunks;
}

async function main() {
  const apiKey = process.env.SUPERMEMORY_API_KEY;
  if (!apiKey) {
    console.error("Error: SUPERMEMORY_API_KEY is required");
    process.exit(1);
  }

  const client = new Supermemory({ apiKey });
  const files = getAllMarkdownFiles(KNOWLEDGE_DIR);

  console.log(`Found ${files.length} knowledge files`);

  let totalChunks = 0;
  let uploaded = 0;

  for (const file of files) {
    const relPath = relative(join(__dirname, "../.."), file);
    const content = readFileSync(file, "utf-8");
    const chunks = chunkMarkdown(content, relPath);
    totalChunks += chunks.length;

    console.log(`\n📄 ${relPath} → ${chunks.length} chunks`);

    for (const chunk of chunks) {
      const enrichedContent = `[Source: ${chunk.metadata.source_file}, Topic: ${chunk.metadata.heading}, Tags: ${chunk.metadata.tags.join(", ")}]\n\n${chunk.content}`;

      try {
        await client.add({
          content: enrichedContent,
          containerTag: CONTAINER_TAG,
        });
        uploaded++;
        process.stdout.write(".");
      } catch (err) {
        console.error(`\n  ✗ Failed: ${(err as Error).message}`);
      }
    }
    console.log();
  }

  console.log(`\n✅ Done: ${uploaded}/${totalChunks} chunks uploaded to Supermemory (containerTag: "${CONTAINER_TAG}")`);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
