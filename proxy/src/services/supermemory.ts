import Supermemory from "supermemory";

// Lazy-initialized client
let client: Supermemory | null = null;

function getClient(): Supermemory | null {
  if (client) return client;
  const apiKey = process.env.SUPERMEMORY_API_KEY;
  if (!apiKey) {
    console.warn("[Supermemory] No API key — memory features disabled");
    return null;
  }
  client = new Supermemory({ apiKey });
  return client;
}

/**
 * Search the shared ClintOS knowledge base (replaces Supabase pgvector).
 */
export async function searchKnowledge(
  query: string,
  limit = 5
): Promise<Array<{ content: string; metadata?: Record<string, unknown> }>> {
  const c = getClient();
  if (!c) return [];

  try {
    const results = await c.search.documents({
      q: query,
      containerTags: ["clintos-knowledge"],
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const docs = (results as any).results ?? (results as any).documents ?? [];
    return docs.slice(0, limit).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (d: any) => {
        // Content is nested inside chunks array (Supermemory v4 response shape)
        const chunks = d.chunks ?? [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const content = chunks.map((ch: any) => ch.content ?? "").filter(Boolean).join("\n")
          || d.content ?? d.text ?? d.chunk ?? "";
        return { content, metadata: d.metadata ?? {} };
      }
    );
  } catch (err) {
    console.error("[Supermemory] Knowledge search failed:", err);
    return [];
  }
}

/**
 * Search Clint's personal narrative memories (separate container, always included).
 */
export async function searchPersonalMemories(
  query: string,
  limit = 4
): Promise<Array<{ content: string; metadata?: Record<string, unknown> }>> {
  const c = getClient();
  if (!c) return [];

  try {
    const results = await c.search.documents({
      q: query,
      containerTags: ["clintos-memories"],
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const docs = (results as any).results ?? (results as any).documents ?? [];
    return docs.slice(0, limit).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (d: any) => {
        const chunks = d.chunks ?? [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const content = chunks.map((ch: any) => ch.content ?? "").filter(Boolean).join("\n")
          || d.content ?? d.text ?? "";
        return { content, metadata: d.metadata ?? {} };
      }
    );
  } catch (err) {
    console.error("[Supermemory] Personal memory search failed:", err);
    return [];
  }
}

/**
 * Search episodic memories for a specific user.
 */
export async function searchUserMemories(
  userId: string,
  query: string,
  limit = 5
): Promise<Array<{ content: string }>> {
  const c = getClient();
  if (!c || !userId || userId === "anonymous" || userId === "evi-default")
    return [];

  try {
    const results = await c.search.documents({
      q: query,
      containerTags: [`user_${userId}`],
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const docs = (results as any).results ?? [];
    return docs.slice(0, limit).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (d: any) => {
        // Extract content from chunks if available
        const chunks = d.chunks ?? [];
        const content = chunks
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((ch: any) => ch.content ?? "")
          .filter(Boolean)
          .join(" ");
        return { content: content || d.title || "" };
      }
    );
  } catch (err) {
    console.error("[Supermemory] User memory search failed:", err);
    return [];
  }
}

/**
 * Get user profile (static + dynamic facts).
 */
export async function getUserProfile(
  userId: string
): Promise<{ static: string; dynamic: string } | null> {
  const c = getClient();
  if (!c || !userId || userId === "anonymous" || userId === "evi-default")
    return null;

  try {
    const result = await c.profile({
      containerTag: `user_${userId}`,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = result as any;
    // Profile fields can be arrays of strings
    const staticFacts = Array.isArray(r.profile?.static)
      ? r.profile.static.join(". ")
      : (r.profile?.static ?? "");
    const dynamicFacts = Array.isArray(r.profile?.dynamic)
      ? r.profile.dynamic.join(". ")
      : (r.profile?.dynamic ?? "");
    return { static: staticFacts, dynamic: dynamicFacts };
  } catch (err) {
    console.error("[Supermemory] Profile fetch failed:", err);
    return null;
  }
}

/**
 * Add a single memory.
 */
export async function addMemory(
  content: string,
  containerTag: string
): Promise<void> {
  const c = getClient();
  if (!c) return;

  try {
    await c.add({ content, containerTag });
  } catch (err) {
    console.error("[Supermemory] Add memory failed:", err);
  }
}

/**
 * Batch add multiple memories.
 */
export async function addMemories(
  items: Array<{ content: string; containerTag: string }>
): Promise<number> {
  const c = getClient();
  if (!c || items.length === 0) return 0;

  let added = 0;
  for (const item of items) {
    try {
      await c.add({ content: item.content, containerTag: item.containerTag });
      added++;
    } catch (err) {
      console.error("[Supermemory] Batch add failed for item:", err);
    }
  }
  return added;
}

/**
 * Get all documents for the memory graph visualization.
 */
export async function getGraphData(): Promise<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  documents: any[];
}> {
  const c = getClient();
  if (!c) return { documents: [] };

  try {
    // Paginate through all documents
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const allSummaries: any[] = [];
    let page = 1;
    let totalPages = 1;

    do {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result: any = await c.documents.list({ page, limit: 50 });
      const items = result.memories ?? result.results ?? result.documents ?? [];
      allSummaries.push(...items);
      totalPages = result.pagination?.totalPages ?? 1;
      page++;
    } while (page <= totalPages);

    console.log(`[Supermemory] Listed ${allSummaries.length} documents for graph`);

    // Fetch full documents with memories (needed for MemoryGraph component)
    const fullDocs = await Promise.all(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      allSummaries.map(async (doc: any) => {
        try {
          const full = await c.documents.get(doc.id);
          // Ensure memories array always exists (MemoryGraph crashes without it)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          if (!(full as any).memories) (full as any).memories = [];
          return full;
        } catch {
          return { ...doc, memories: [] };
        }
      })
    );

    return { documents: fullDocs };
  } catch (err) {
    console.error("[Supermemory] Graph data fetch failed:", err);
    return { documents: [] };
  }
}

/**
 * Check if Supermemory is configured.
 */
export function isSupermemoryEnabled(): boolean {
  return !!process.env.SUPERMEMORY_API_KEY;
}
