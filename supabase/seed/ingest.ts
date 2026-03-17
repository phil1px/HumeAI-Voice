/**
 * Knowledge base ingestion script.
 * Reads all markdown files from knowledge/, chunks them,
 * generates embeddings, and upserts into Supabase.
 *
 * Usage: npx tsx supabase/seed/ingest.ts
 */

import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import { glob } from "glob";
import { readFileSync } from "fs";
import { chunkMarkdown, type Chunk } from "../../src/lib/rag/chunker";

// Load env from .env.local
import { config } from "dotenv";
config({ path: ".env.local" });

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts,
  });
  return response.data
    .sort((a, b) => a.index - b.index)
    .map((d) => d.embedding);
}

async function main() {
  console.log("Finding knowledge base files...");
  const files = await glob("knowledge/**/*.md");
  console.log(`Found ${files.length} files`);

  if (files.length === 0) {
    console.log("No markdown files found in knowledge/. Nothing to ingest.");
    return;
  }

  // Chunk all files
  const allChunks: Chunk[] = [];
  for (const file of files) {
    const content = readFileSync(file, "utf-8");
    const chunks = chunkMarkdown(content, file);
    allChunks.push(...chunks);
    console.log(`  ${file}: ${chunks.length} chunks`);
  }

  console.log(`\nTotal chunks: ${allChunks.length}`);

  if (allChunks.length === 0) {
    console.log("No non-empty chunks found. Fill in your knowledge base templates first.");
    return;
  }

  // Generate embeddings in batches of 100
  console.log("Generating embeddings...");
  const BATCH_SIZE = 100;
  const embeddings: number[][] = [];
  for (let i = 0; i < allChunks.length; i += BATCH_SIZE) {
    const batch = allChunks.slice(i, i + BATCH_SIZE);
    const batchEmbeddings = await generateEmbeddings(
      batch.map((c) => c.content)
    );
    embeddings.push(...batchEmbeddings);
    console.log(
      `  Embedded ${Math.min(i + BATCH_SIZE, allChunks.length)}/${allChunks.length}`
    );
  }

  // Clear existing documents and insert new ones
  console.log("Clearing existing documents...");
  const { error: deleteError } = await supabase
    .from("documents")
    .delete()
    .neq("id", 0); // delete all rows

  if (deleteError) {
    console.error("Error clearing documents:", deleteError);
    return;
  }

  console.log("Inserting new documents...");
  const rows = allChunks.map((chunk, i) => ({
    content: chunk.content,
    metadata: chunk.metadata,
    embedding: JSON.stringify(embeddings[i]),
  }));

  // Insert in batches
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error: insertError } = await supabase
      .from("documents")
      .insert(batch);

    if (insertError) {
      console.error("Error inserting batch:", insertError);
      return;
    }
    console.log(
      `  Inserted ${Math.min(i + BATCH_SIZE, rows.length)}/${rows.length}`
    );
  }

  console.log("\nIngestion complete!");
}

main().catch(console.error);
