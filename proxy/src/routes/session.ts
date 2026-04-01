import { Router, type Request, type Response } from "express";
import { flushMemories, clearSession } from "../services/memory-store.js";

const router = Router();

/**
 * POST /session/:sessionId/end
 *
 * Flush pending memories to Supermemory and clean up session state.
 * Called by frontend on chat close or page unload.
 */
router.post("/session/:sessionId/end", async (req: Request, res: Response) => {
  const sessionId = req.params.sessionId as string;

  try {
    const flushed = await flushMemories(sessionId);
    clearSession(sessionId);

    console.log(
      JSON.stringify({
        type: "session-end",
        session_id: sessionId,
        memories_flushed: flushed,
        timestamp: new Date().toISOString(),
      })
    );

    res.json({ flushed });
  } catch (error) {
    console.error("session-end error:", error);
    res.status(500).json({ error: "Failed to flush session." });
  }
});

export default router;
