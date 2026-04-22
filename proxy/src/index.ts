import "dotenv/config";
import express from "express";
import cors from "cors";

import healthRouter from "./routes/health.js";
import textChatRouter from "./routes/text-chat.js";
import chatCompletionsRouter from "./routes/chat-completions.js";
import pendingActionsRouter from "./routes/pending-actions.js";
import uiStateRouter from "./routes/ui-state.js";
import sessionRouter from "./routes/session.js";
import knowledgeGraphRouter from "./routes/knowledge-graph.js";
import { flushIdleSessions } from "./services/memory-store.js";

const app = express();
const PORT = parseInt(process.env.PORT ?? "3001", 10);

// CORS — allow frontend origins
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim());

function isAllowedOrigin(origin: string): boolean {
  // Exact match against configured list
  if (allowedOrigins.includes(origin)) return true;
  // Allow any Vercel deployment of this project (covers preview + production aliases)
  // Matches: portfolio-workspace-<hash>-mcmnmns-projects.vercel.app
  if (/^https:\/\/portfolio-workspace-[a-z0-9]+-mcmnmns-projects\.vercel\.app$/.test(origin)) return true;
  // Stable Vercel project aliases (no hash segment)
  const stableAliases = [
    "https://portfolio-workspace-swart.vercel.app",
    "https://portfolio-workspace-mcmnmns-projects.vercel.app",
    "https://portfolio-workspace-git-main-mcmnmns-projects.vercel.app",
  ];
  if (stableAliases.includes(origin)) return true;
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, server-to-server)
      if (!origin || isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        console.warn(`CORS blocked origin: ${origin}`);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));

// Routes
app.use(healthRouter);
app.use(textChatRouter);
app.use(chatCompletionsRouter);
app.use(pendingActionsRouter);
app.use(uiStateRouter);
app.use(sessionRouter);
app.use(knowledgeGraphRouter);

// Idle session flush — every 5 minutes, flush sessions idle >15 minutes
setInterval(() => {
  flushIdleSessions().catch((err) =>
    console.error("[IdleFlush] Error:", err)
  );
}, 5 * 60 * 1000);

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Portfolio proxy running on port ${PORT}`);
  console.log(`   Allowed origins: ${allowedOrigins.join(", ")}`);
  console.log(
    `   Anthropic API: ${process.env.ANTHROPIC_API_KEY ? "✓" : "✗"}`
  );
  console.log(`   Supabase: ${process.env.SUPABASE_URL ? "✓" : "✗"}`);
  console.log(`   OpenAI: ${process.env.OPENAI_API_KEY ? "✓" : "✗"}`);
  console.log(
    `   Supermemory: ${process.env.SUPERMEMORY_API_KEY ? "✓" : "disabled (no API key)"}`
  );
});
