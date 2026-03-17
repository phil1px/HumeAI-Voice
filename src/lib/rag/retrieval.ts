import { getSupabase } from "@/lib/supabase";
import { generateEmbedding } from "./embeddings";

export interface RetrievedChunk {
  content: string;
  metadata: Record<string, unknown>;
  similarity: number;
}

/**
 * Retrieve the most relevant knowledge chunks for a user query.
 * Embeds the query, then performs vector similarity search via Supabase RPC.
 */
export async function retrieveContext(
  query: string,
  topK: number = 5,
  threshold: number = 0.7
): Promise<RetrievedChunk[]> {
  const queryEmbedding = await generateEmbedding(query);

  const { data, error } = await getSupabase().rpc("match_documents", {
    query_embedding: JSON.stringify(queryEmbedding),
    match_threshold: threshold,
    match_count: topK,
  });

  if (error) {
    console.error("Retrieval error:", error);
    return [];
  }

  return (data ?? []).map(
    (row: { content: string; metadata: Record<string, unknown>; similarity: number }) => ({
      content: row.content,
      metadata: row.metadata,
      similarity: row.similarity,
    })
  );
}
