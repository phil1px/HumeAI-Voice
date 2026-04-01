import { Router, type Request, type Response } from "express";
import { getGraphData, isSupermemoryEnabled } from "../services/supermemory.js";

const router = Router();

// Cache graph data (refreshes every 5 minutes)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let graphCache: { documents: any[] } | null = null;
let graphCacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000;

/**
 * GET /knowledge-graph
 *
 * Returns all documents for the @supermemory/memory-graph visualization.
 */
router.get("/knowledge-graph", async (_req: Request, res: Response) => {
  if (!isSupermemoryEnabled()) {
    res.json({ documents: [] });
    return;
  }

  const now = Date.now();
  if (graphCache && now - graphCacheTime < CACHE_TTL) {
    res.json(graphCache);
    return;
  }

  try {
    const data = await getGraphData();
    graphCache = data;
    graphCacheTime = now;
    console.log(`[KnowledgeGraph] Fetched ${data.documents.length} documents`);
    res.json(data);
  } catch (error) {
    console.error("[KnowledgeGraph] Error:", error);
    res.status(500).json({ error: "Failed to fetch graph data." });
  }
});

export default router;
