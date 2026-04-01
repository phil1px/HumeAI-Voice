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
