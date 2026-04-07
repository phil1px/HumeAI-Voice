import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import {
  isSupermemoryEnabled,
  searchKnowledge,
  searchPersonalMemories,
  searchUserMemories,
  getUserProfile,
} from "./supermemory.js";

let supabase: SupabaseClient | null = null;
let openai: OpenAI | null = null;

function getSupabase(): SupabaseClient {
  if (!supabase) {
    supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
  }
  return supabase;
}

function getOpenAI(): OpenAI {
  if (!openai) {
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });
  }
  return openai;
}

interface RetrievedChunk {
  content: string;
  metadata: {
    source_file?: string;
    heading?: string;
  };
  similarity: number;
}

/**
 * Generate an embedding for a query string using OpenAI text-embedding-3-small.
 */
async function generateEmbedding(text: string): Promise<number[]> {
  const response = await getOpenAI().embeddings.create({
    model: "text-embedding-3-small",
    input: text,
  });
  return response.data[0].embedding;
}

/**
 * Retrieve relevant knowledge chunks.
 * Uses Supermemory if configured, falls back to Supabase pgvector.
 */
export async function retrieveContext(
  query: string,
  matchCount = 8,
  threshold = 0.7
): Promise<RetrievedChunk[]> {
  // Use Supermemory if configured
  if (isSupermemoryEnabled()) {
    try {
      console.log("[RAG] Using Supermemory for knowledge retrieval");
      // Search both containers in parallel: structured knowledge + personal narratives
      const [knowledgeResults, memoryResults] = await Promise.all([
        searchKnowledge(query, matchCount),
        searchPersonalMemories(query, 4),
      ]);
      // Merge: knowledge first, then personal memories (deduped by content)
      const seen = new Set<string>();
      const merged = [...knowledgeResults, ...memoryResults].filter((r) => {
        const key = r.content.slice(0, 80);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      console.log(`[RAG] knowledge: ${knowledgeResults.length}, memories: ${memoryResults.length}, merged: ${merged.length}`);
      return merged.map((r) => ({
        content: r.content,
        metadata: {
          source_file: (r.metadata?.source_file as string) ?? undefined,
          heading: (r.metadata?.heading as string) ?? undefined,
        },
        similarity: 1.0,
      }));
    } catch (err) {
      console.error("[RAG] Supermemory failed, falling back to Supabase:", err);
      // Fall through to Supabase
    }
  }

  // Supabase pgvector fallback
  try {
    const embedding = await generateEmbedding(query);

    const { data, error } = await getSupabase().rpc("match_documents", {
      query_embedding: embedding,
      match_threshold: threshold,
      match_count: matchCount,
    });

    if (error) {
      console.error("RAG retrieval error:", error);
      return [];
    }

    return (data ?? []).map((row: Record<string, unknown>) => ({
      content: row.content as string,
      metadata: (row.metadata as Record<string, string>) ?? {},
      similarity: row.similarity as number,
    }));
  } catch (error) {
    console.error("RAG retrieval error:", error);
    return [];
  }
}

/**
 * Format retrieved chunks into a context string for the system prompt.
 */
export function formatContext(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (chunk) =>
        `[Source: ${chunk.metadata.source_file ?? "unknown"}, Topic: ${chunk.metadata.heading ?? "general"}]\n${chunk.content}`
    )
    .join("\n\n---\n\n");
}

/**
 * Retrieve user-specific context from Supermemory (memories + profile).
 */
export async function retrieveUserContext(
  userId: string,
  query: string
): Promise<{ memories: string; profile: string }> {
  console.log(`[RAG] Retrieving user context for userId: "${userId}", supermemory: ${isSupermemoryEnabled()}`);
  if (
    !isSupermemoryEnabled() ||
    !userId ||
    userId === "anonymous" ||
    userId === "evi-default"
  ) {
    return { memories: "", profile: "" };
  }

  try {
    const [userMems, userProfile] = await Promise.all([
      searchUserMemories(userId, query, 5),
      getUserProfile(userId),
    ]);

    const memories = userMems
      .map((m) => `- ${m.content}`)
      .join("\n");

    let profile = "";
    if (userProfile) {
      const parts: string[] = [];
      if (userProfile.static) parts.push(userProfile.static);
      if (userProfile.dynamic) parts.push(userProfile.dynamic);
      profile = parts.join("\n");
    }

    console.log(`[RAG] User context — memories: ${userMems.length} items, profile: ${profile ? "found" : "empty"}`);
    if (profile) console.log(`[RAG] Profile: ${profile.slice(0, 100)}`);

    return { memories, profile };
  } catch (err) {
    console.error("[RAG] User context retrieval failed:", err);
    return { memories: "", profile: "" };
  }
}
