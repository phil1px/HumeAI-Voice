import { Router, type Request, type Response } from "express";
import { consumeMetadata, consumeActions } from "../services/action-store.js";

const router = Router();

/**
 * GET /pending-actions/:sessionId
 *
 * Frontend polls this after each assistant_message to get:
 * - Response metadata (tone, scene, attachments) for video clip selection
 * - UI actions (navigate, theme change, etc.) to execute
 *
 * Both are consumed on read (cleared after retrieval).
 */
router.get("/pending-actions/:sessionId", (req: Request, res: Response) => {
  const sessionId = req.params.sessionId as string;

  const metadata = consumeMetadata(sessionId);
  const actions = consumeActions(sessionId);

  res.json({ metadata, actions });
});

export default router;
