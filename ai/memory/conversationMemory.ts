import type { ModelMessage } from "ai";

export type ConversationRole = "human" | "user" | "ai" | "assistant";

interface SessionEntry {
  messages: ModelMessage[];
  lastAccessedAt: number;
}

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_SESSIONS = 1000;
const MAX_MESSAGES_PER_SESSION = 30;

class ConversationManager {
  private sessions = new Map<string, SessionEntry>();

  private getOrCreateSession(sessionId: string): SessionEntry {
    const now = Date.now();
    const existing = this.sessions.get(sessionId);

    if (existing) {
      if (now - existing.lastAccessedAt > SESSION_TTL_MS) {
        this.sessions.delete(sessionId);
      } else {
        existing.lastAccessedAt = now;
        // Refresh LRU position
        this.sessions.delete(sessionId);
        this.sessions.set(sessionId, existing);
        return existing;
      }
    }

    // Evict expired entries first, then oldest LRU entry if still at capacity
    if (this.sessions.size >= MAX_SESSIONS) {
      for (const [id, entry] of this.sessions.entries()) {
        if (now - entry.lastAccessedAt > SESSION_TTL_MS) {
          this.sessions.delete(id);
        }
      }
      if (this.sessions.size >= MAX_SESSIONS) {
        const oldestKey = this.sessions.keys().next().value;
        if (oldestKey !== undefined) {
          this.sessions.delete(oldestKey);
        }
      }
    }

    const fresh: SessionEntry = { messages: [], lastAccessedAt: now };
    this.sessions.set(sessionId, fresh);
    return fresh;
  }

  getMemory(sessionId: string): ModelMessage[] {
    return this.getOrCreateSession(sessionId).messages;
  }

  async addMessage(
    sessionId: string,
    role: ConversationRole,
    content: string
  ): Promise<void> {
    const session = this.getOrCreateSession(sessionId);

    if (role === "human" || role === "user") {
      session.messages.push({ role: "user", content });
    } else if (role === "ai" || role === "assistant") {
      session.messages.push({ role: "assistant", content });
    }

    if (session.messages.length > MAX_MESSAGES_PER_SESSION) {
      session.messages.splice(
        0,
        session.messages.length - MAX_MESSAGES_PER_SESSION
      );
    }
  }

  async getHistory(sessionId: string): Promise<ModelMessage[]> {
    return [...this.getOrCreateSession(sessionId).messages];
  }

  async clearHistory(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
  }

  async getRecentHistory(
    sessionId: string,
    limit: number = 10
  ): Promise<ModelMessage[]> {
    const messages = await this.getHistory(sessionId);
    return messages.slice(-limit);
  }
}

export const conversationManager = new ConversationManager();
