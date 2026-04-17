import { Router, type Request, type Response } from "express";
import { retrieveContext, formatContext, retrieveUserContext } from "../services/rag.js";
import { buildSystemPrompt, UI_ACTIONS_PROMPT } from "../services/prompt-builder.js";
import { callClaude, parseClaudeJson } from "../services/claude.js";
import { streamAsOpenAISSE } from "../lib/openai-sse.js";
import {
  checkRateLimit,
  storeMetadata,
  queueAction,
  getUIState,
  validateUIAction,
} from "../services/action-store.js";
import { addPendingMemory, getSessionUserId } from "../services/memory-store.js";

const router = Router();


/**
 * POST /chat/completions
 *
 * OpenAI-compatible endpoint for Hume EVI.
 * Receives messages in OpenAI format, runs RAG + Claude, streams back SSE.
 */
router.post("/chat/completions", async (req: Request, res: Response) => {
  try {
    const ip =
      req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ??
      req.ip ??
      "unknown";

    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: "Rate limit exceeded." });
      return;
    }

    const body = req.body as {
      messages?: { role: string; content: unknown }[];
      model?: string;
      stream?: boolean;
    };

    // Normalize content — Hume may send content as string or array of objects
    function normalizeContent(content: unknown): string {
      if (typeof content === "string") return content;
      if (Array.isArray(content)) {
        return content
          .map((c: { type?: string; text?: string }) =>
            c.type === "text" && c.text ? c.text : ""
          )
          .filter(Boolean)
          .join(" ");
      }
      return String(content ?? "");
    }

    const incomingMessages = (body.messages ?? []).map((m) => ({
      role: m.role,
      content: normalizeContent(m.content),
    }));

    // Extract the latest user message for RAG
    const lastUserMsg = [...incomingMessages]
      .reverse()
      .find((m) => m.role === "user");
    const userText = lastUserMsg?.content ?? "";

    if (!userText) {
      console.warn("chat-completions: No user message found in:", JSON.stringify(body.messages?.slice(-2)));
      res.status(400).json({ error: "No user message found." });
      return;
    }

    // Session ID from custom header or default
    const sessionId =
      (req.headers["x-session-id"] as string) ?? "evi-default";

    // Resolve userId from UI state (set by frontend before EVI starts)
    const uiState = getUIState(sessionId);
    const userId = (uiState.user_id as string) || getSessionUserId(sessionId);

    // RAG retrieval + user memory retrieval in parallel
    const [chunks, userContext] = await Promise.all([
      retrieveContext(userText),
      userText.length >= 10
        ? retrieveUserContext(userId, userText)
        : Promise.resolve({ memories: "", profile: "" }),
    ]);
    const contextText = formatContext(chunks);

    let uiContext = "";
    if (uiState.theme) {
      uiContext = `\n**Current Theme:** ${uiState.theme} mode`;
    }

    // Build system prompt with all context including user memory
    const systemPrompt = buildSystemPrompt(contextText + uiContext, {
      userMemoryContext: userContext.memories,
      userProfileContext: userContext.profile,
      uiActionsPrompt: UI_ACTIONS_PROMPT,
    });

    // Convert OpenAI messages to Claude format (take last 6)
    const claudeMessages = incomingMessages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-6)
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

    // Call Claude (non-streaming, we parse JSON then stream reply_text)
    const responseText = await callClaude(systemPrompt, claudeMessages);

    // Parse Claude's JSON response
    let parsed: Record<string, unknown>;
    try {
      parsed = parseClaudeJson(responseText);
    } catch {
      console.error("Failed to parse Claude JSON:", responseText);
      parsed = {
        reply_text: responseText || "I'm having trouble responding right now.",
        tone: "neutral",
        scene: null,
        safety_flag: false,
      };
    }

    const replyText = (parsed.reply_text as string) ?? "";
    const tone = (parsed.tone as string) ?? "neutral";
    const scene = (parsed.scene as string) ?? null;
    const safetyFlag = (parsed.safety_flag as boolean) ?? false;
    const attachments = (parsed.attachments as unknown[]) ?? [];

    // Process memories_to_save (batch for flush on session end)
    if (parsed.memories_to_save && Array.isArray(parsed.memories_to_save)) {
      for (const mem of parsed.memories_to_save as Array<{
        content: string;
        type: string;
      }>) {
        if (!mem.content) continue;
        // Store all user memories in the same container — Supermemory's profile()
        // API automatically extracts static vs dynamic facts
        const containerTag = `user_${userId}`;
        addPendingMemory(sessionId, mem.content, containerTag);
      }
    }

    // Store metadata for frontend to poll
    storeMetadata(sessionId, {
      tone,
      scene,
      attachments: attachments as Array<{
        type: string;
        url: string;
        title?: string;
        description?: string;
      }>,
      safety_flag: safetyFlag,
      timestamp: Date.now(),
    });

    // Validate and queue UI action against strict allowlist
    if (parsed.ui_action) {
      const actionData = parsed.ui_action as {
        action: string;
        target?: string;
      };
      const validated = validateUIAction(
        actionData.action,
        actionData.target ?? null
      );
      if (validated) {
        queueAction(sessionId, validated);
      } else {
        console.warn(
          "[chat-completions] Rejected disallowed ui_action:",
          JSON.stringify(actionData)
        );
      }
    }

    // Queue panel state switch for frontend to pick up via pending-actions poll
    if (parsed.panelState && typeof parsed.panelState === "string") {
      const validPanelStates = ["idle", "work", "detail", "resume", "contact"];
      if (validPanelStates.includes(parsed.panelState)) {
        const panelAction: import("../services/action-store.js").UIAction = {
          action: "set_panel",
          target: parsed.panelState as string,
          timestamp: Date.now(),
        };
        if (parsed.panelState === "detail" && parsed.projectId && typeof parsed.projectId === "string") {
          const validProjectIds = ["gb", "tl", "um", "vs"];
          if (validProjectIds.includes(parsed.projectId as string)) {
            panelAction.projectId = parsed.projectId as string;
          }
        }
        queueAction(sessionId, panelAction);
      }
    }

    // Audit log
    console.log(
      JSON.stringify({
        type: "chat-completions",
        session_id: sessionId,
        message: userText.slice(0, 100),
        reply_length: replyText.length,
        tone,
        scene,
        safety_flag: safetyFlag,
        timestamp: new Date().toISOString(),
      })
    );

    // Stream reply_text as OpenAI SSE for Hume to speak
    const id = `chatcmpl-${Date.now()}`;
    streamAsOpenAISSE(res, replyText, id);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const errStatus = (error as { status?: number }).status;
    console.error("chat-completions error:", errMsg, errStatus ? `(status: ${errStatus})` : "");
    // If headers not sent yet, send error
    if (!res.headersSent) {
      res.status(500).json({ error: `Internal error: ${errMsg}` });
    } else {
      res.end();
    }
  }
});

export default router;
