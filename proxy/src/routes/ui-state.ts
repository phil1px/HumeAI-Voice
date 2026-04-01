import { Router, type Request, type Response } from "express";
import { setUIState } from "../services/action-store.js";

const router = Router();

/**
 * POST /ui-state/:sessionId
 *
 * Frontend reports current UI state (theme, page, etc.)
 * so Claude can make contextual decisions about UI actions.
 */
router.post("/ui-state/:sessionId", (req: Request, res: Response) => {
  const sessionId = req.params.sessionId as string;
  const state = req.body;

  if (!state || typeof state !== "object") {
    res.status(400).json({ error: "Invalid state object." });
    return;
  }

  setUIState(sessionId, state);
  res.json({ success: true });
});

export default router;
