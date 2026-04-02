import { Router, type Request, type Response } from "express";
import { retrieveContext, formatContext, retrieveUserContext } from "../services/rag.js";
import { buildSystemPrompt, UI_ACTIONS_PROMPT } from "../services/prompt-builder.js";
import { callClaudeStream, parseClaudeJson } from "../services/claude.js";
import {
  checkRateLimit,
  checkSessionLimit,
  storeMetadata,
  validateUIAction,
} from "../services/action-store.js";
import { addPendingMemory } from "../services/memory-store.js";

const router = Router();

interface TextChatBody {
  message: string;
  session_id?: string;
  user_id?: string;
  history?: { role: "user" | "assistant"; content: string }[];
}

router.post("/text-chat", async (req: Request, res: Response) => {
  try {
    // Rate limit by IP
    const ip =
      req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ??
      req.ip ??
      "unknown";

    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: "Rate limit exceeded. Please try again later." });
      return;
    }

    const body = req.body as TextChatBody;
    const { message, session_id, user_id, history } = body;

    // Input validation
    if (!message || typeof message !== "string") {
      res.status(400).json({ error: "Message is required." });
      return;
    }

    if (message.length > 500) {
      res.status(400).json({ error: "Message too long. Maximum 500 characters." });
      return;
    }

    // Resolve user + session IDs
    const sessionId = session_id ?? "anonymous";
    const userId = user_id ?? sessionId;

    const session = checkSessionLimit(sessionId);
    if (!session.allowed) {
      res.json({
        reply_text:
          "We've had a great chat! If you'd like to continue the conversation, feel free to reach out to the real Clint through the contact info on the site.",
        tone: "friendly",
        scene: null,
        safety_flag: false,
        attachments: [],
      });
      return;
    }

    // RAG retrieval + user memory retrieval in parallel
    const [chunks, userContext] = await Promise.all([
      retrieveContext(message),
      message.length >= 10
        ? retrieveUserContext(userId, message)
        : Promise.resolve({ memories: "", profile: "" }),
    ]);
    const contextText = formatContext(chunks);

    // Build system prompt with user memory context + UI actions
    const systemPrompt = buildSystemPrompt(contextText, {
      userMemoryContext: userContext.memories,
      userProfileContext: userContext.profile,
      uiActionsPrompt: UI_ACTIONS_PROMPT,
    });

    // Build conversation messages
    const messages: { role: "user" | "assistant"; content: string }[] = [];
    if (history && Array.isArray(history)) {
      const recentHistory = history.slice(-6);
      for (const msg of recentHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          messages.push({ role: msg.role, content: msg.content });
        }
      }
    }
    messages.push({ role: "user", content: message });

    // Switch to SSE streaming
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const writeDelta = (text: string) => {
      res.write(`data: ${JSON.stringify({ type: "delta", text })}\n\n`);
    };

    // Stream Claude response
    let responseText: string;
    try {
      responseText = await callClaudeStream(systemPrompt, messages, writeDelta);
    } catch (err) {
      console.error("[text-chat] Claude stream error:", err);
      res.write(
        `data: ${JSON.stringify({ type: "error", message: "Something went wrong. Please try again." })}\n\n`
      );
      res.end();
      return;
    }

    // Parse JSON response
    let parsed: Record<string, unknown>;
    try {
      parsed = parseClaudeJson(responseText);
    } catch {
      console.error("Failed to parse Claude JSON response:", responseText);
      parsed = {
        reply_text: responseText || "I'm having trouble responding right now.",
        tone: "neutral",
        scene: null,
        safety_flag: false,
        safety_reason: null,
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
        const containerTag = `user_${userId}`;
        addPendingMemory(sessionId, mem.content, containerTag);
      }
    }

    // Validate UI action against strict allowlist
    let validatedAction: { action: string; target: string | null } | null = null;
    if (parsed.ui_action) {
      const actionData = parsed.ui_action as { action: string; target?: string };
      const validated = validateUIAction(actionData.action, actionData.target ?? null);
      if (validated) {
        validatedAction = { action: validated.action, target: validated.target };
      } else {
        console.warn(
          "[text-chat] Rejected disallowed ui_action:",
          JSON.stringify(actionData)
        );
      }
    }

    // Store metadata for pending-actions (in case frontend polls)
    storeMetadata(sessionId, {
      tone,
      scene,
      attachments: attachments as ResponseMetadataAttachment[],
      safety_flag: safetyFlag,
      timestamp: Date.now(),
    });

    // Audit log
    console.log(
      JSON.stringify({
        type: "text-chat",
        session_id: sessionId,
        message: message.slice(0, 100),
        reply_length: replyText.length,
        tone,
        scene,
        safety_flag: safetyFlag,
        timestamp: new Date().toISOString(),
      })
    );

    // Emit done event with full parsed response
    const finalResponse = {
      reply_text: replyText,
      tone,
      scene,
      safety_flag: safetyFlag,
      safety_reason: parsed.safety_reason ?? null,
      attachments,
      ...(validatedAction ? { ui_action: validatedAction } : {}),
    };

    res.write(`data: ${JSON.stringify({ type: "done", response: finalResponse })}\n\n`);
    res.end();
  } catch (error) {
    console.error("text-chat error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Something went wrong. Please try again." });
    } else {
      res.write(
        `data: ${JSON.stringify({ type: "error", message: "Something went wrong. Please try again." })}\n\n`
      );
      res.end();
    }
  }
});

// Type helper
type ResponseMetadataAttachment = {
  type: string;
  url: string;
  title?: string;
  description?: string;
};

export default router;
