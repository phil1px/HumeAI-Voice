/**
 * In-memory stores for pending actions, response metadata, UI state, and rate limiting.
 * These are ephemeral — reset on deploy. Acceptable for a portfolio site.
 */

export interface ResponseMetadata {
  tone: string;
  scene: string | null;
  attachments: Array<{
    type: string;
    url: string;
    title?: string;
    description?: string;
  }>;
  safety_flag: boolean;
  timestamp: number;
}

export interface UIAction {
  action: string;
  target: string | null;
  timestamp: number;
  /** Optional extra payload (e.g. projectId for set_panel action) */
  projectId?: string;
}

// Strict allowlist of actions Clint OS can trigger
export const ALLOWED_UI_ACTIONS = new Set([
  "open_memory_graph",
  "open_video_sub7",
  "open_case_study",
  "open_all_case_studies",
  "close_window",
  "open_chat",
  "close_chat",
  "end_call",
]);

export const ALLOWED_CASE_STUDY_SLUGS = new Set([
  "transient-labs-the-lab",
  "united-masters-wallet",
  "united-masters-subscriptions",
]);

export const ALLOWED_CLOSE_TARGETS = new Set([
  "memory_graph",
  "all_case_studies",
  "all_videos",
  "all",
]);

/**
 * Validate a UI action against the strict allowlist.
 * Returns the sanitised action if valid, null if it should be dropped.
 */
export function validateUIAction(
  action: string,
  target: string | null
): UIAction | null {
  if (!ALLOWED_UI_ACTIONS.has(action)) return null;

  if (action === "open_case_study") {
    if (!target || !ALLOWED_CASE_STUDY_SLUGS.has(target)) return null;
  }

  if (action === "close_window") {
    if (!target || !ALLOWED_CLOSE_TARGETS.has(target)) return null;
  }

  return { action, target, timestamp: Date.now() };
}

export interface UIState {
  theme?: string;
  currentPage?: string;
  [key: string]: unknown;
}

// Response metadata (tone, scene, attachments) — consumed by frontend after each assistant message
const responseMetadata = new Map<string, ResponseMetadata>();

// Pending UI actions — consumed by frontend polling
const pendingActions = new Map<string, UIAction[]>();

// UI state reported by frontend
const uiStates = new Map<string, UIState>();

// Session message counts
const sessionCounts = new Map<string, number>();

// Rate limiting: IP -> timestamps[]
const rateLimitMap = new Map<string, number[]>();

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX = 30;
const MAX_SESSION_MESSAGES = 20;

// --- Response Metadata ---

export function storeMetadata(sessionId: string, meta: ResponseMetadata): void {
  responseMetadata.set(sessionId, meta);
}

export function consumeMetadata(sessionId: string): ResponseMetadata | null {
  const meta = responseMetadata.get(sessionId) ?? null;
  if (meta) responseMetadata.delete(sessionId);
  return meta;
}

// --- Pending Actions ---

export function queueAction(sessionId: string, action: UIAction): void {
  // Store latest action only (prevents queue buildup)
  pendingActions.set(sessionId, [action]);
}

export function consumeActions(sessionId: string): UIAction[] {
  const actions = pendingActions.get(sessionId) ?? [];
  pendingActions.delete(sessionId);
  return actions;
}

// --- UI State ---

export function setUIState(sessionId: string, state: UIState): void {
  uiStates.set(sessionId, { ...uiStates.get(sessionId), ...state });
}

export function getUIState(sessionId: string): UIState {
  return uiStates.get(sessionId) ?? {};
}

// --- Session Tracking ---

export function checkSessionLimit(sessionId: string): {
  allowed: boolean;
  count: number;
} {
  const count = sessionCounts.get(sessionId) ?? 0;
  if (count >= MAX_SESSION_MESSAGES) {
    return { allowed: false, count };
  }
  sessionCounts.set(sessionId, count + 1);
  return { allowed: true, count: count + 1 };
}

// --- Rate Limiting ---

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX) {
    return false;
  }

  recent.push(now);
  rateLimitMap.set(ip, recent);
  return true;
}
