import { addMemories } from "./supermemory.js";

interface PendingMemory {
  content: string;
  containerTag: string;
}

interface SessionMemory {
  userId: string;
  pendingMemories: PendingMemory[];
  lastActivity: number;
}

const sessions = new Map<string, SessionMemory>();

export function getOrCreateSession(sessionId: string): SessionMemory {
  let session = sessions.get(sessionId);
  if (!session) {
    session = {
      userId: sessionId,
      pendingMemories: [],
      lastActivity: Date.now(),
    };
    sessions.set(sessionId, session);
  }
  session.lastActivity = Date.now();
  return session;
}

export function setSessionUserId(sessionId: string, userId: string): void {
  const session = getOrCreateSession(sessionId);
  session.userId = userId;
}

export function getSessionUserId(sessionId: string): string {
  return sessions.get(sessionId)?.userId ?? sessionId;
}

export function addPendingMemory(
  sessionId: string,
  content: string,
  containerTag: string
): void {
  const session = getOrCreateSession(sessionId);
  session.pendingMemories.push({ content, containerTag });
  console.log(
    `[MemoryStore] Queued memory for session ${sessionId}: "${content.slice(0, 60)}..." (${session.pendingMemories.length} pending)`
  );
}

/**
 * Flush all pending memories to Supermemory. Returns count flushed.
 */
export async function flushMemories(sessionId: string): Promise<number> {
  const session = sessions.get(sessionId);
  if (!session || session.pendingMemories.length === 0) return 0;

  const items = [...session.pendingMemories];
  session.pendingMemories = [];

  console.log(
    `[MemoryStore] Flushing ${items.length} memories for session ${sessionId}`
  );

  const count = await addMemories(items);
  console.log(`[MemoryStore] Flushed ${count}/${items.length} memories`);
  return count;
}

export function clearSession(sessionId: string): void {
  sessions.delete(sessionId);
}

/**
 * Flush sessions idle for more than maxIdleMs. Called by the idle-flush interval.
 */
export async function flushIdleSessions(
  maxIdleMs: number = 15 * 60 * 1000
): Promise<void> {
  const now = Date.now();
  for (const [sessionId, session] of sessions) {
    if (now - session.lastActivity > maxIdleMs && session.pendingMemories.length > 0) {
      console.log(`[MemoryStore] Auto-flushing idle session ${sessionId}`);
      await flushMemories(sessionId);
      sessions.delete(sessionId);
    }
  }
}
