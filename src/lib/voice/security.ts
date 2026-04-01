/**
 * Voice security validation module.
 * Enforces safety rules before text is sent to TTS.
 */

interface SecurityResult {
  allowed: boolean;
  reason?: string;
}

/** Max characters allowed per TTS call */
const MAX_TTS_LENGTH = 1500;

/** Track recent TTS scripts per session for anti-harvesting */
const sessionScripts = new Map<string, Set<string>>();

/** Track TTS call counts per session */
const sessionTtsCounts = new Map<string, number>();

/** Max TTS calls per session */
const MAX_TTS_PER_SESSION = 10;

/**
 * Validate whether text is safe to send to the TTS voice clone.
 */
export function validateForTts(
  text: string,
  sessionId: string,
  safetyFlag: boolean
): SecurityResult {
  // Block if Claude flagged it as unsafe
  if (safetyFlag) {
    return { allowed: false, reason: "Response flagged by safety filter" };
  }

  // Length cap
  if (text.length > MAX_TTS_LENGTH) {
    return {
      allowed: false,
      reason: `Text exceeds ${MAX_TTS_LENGTH} character limit for TTS`,
    };
  }

  // Rate limit per session
  const count = sessionTtsCounts.get(sessionId) ?? 0;
  if (count >= MAX_TTS_PER_SESSION) {
    return {
      allowed: false,
      reason: `Session exceeded ${MAX_TTS_PER_SESSION} TTS call limit`,
    };
  }

  // Anti-harvesting: reject duplicate text in the same session
  const scripts = sessionScripts.get(sessionId) ?? new Set();
  const normalized = text.trim().toLowerCase();
  if (scripts.has(normalized)) {
    return {
      allowed: false,
      reason: "Duplicate TTS request detected (anti-harvesting)",
    };
  }

  // All checks passed — record this usage
  scripts.add(normalized);
  sessionScripts.set(sessionId, scripts);
  sessionTtsCounts.set(sessionId, count + 1);

  return { allowed: true };
}

/**
 * Clean up session tracking data.
 * Call this when a session expires or is destroyed.
 */
export function clearSession(sessionId: string): void {
  sessionScripts.delete(sessionId);
  sessionTtsCounts.delete(sessionId);
}
