import crypto from "node:crypto";
import { Server } from "socket.io";
import {
  streamPortfolioChat,
  mapPortfolioError,
  streamPritikaPortfolioChat,
  mapPritikaPortfolioError,
} from "../ai/services/public.service.js";
import { conversationManager } from "../ai/memory/conversationMemory.js";
import { validateChatPayload } from "../controllers/public.controller.js";
import { socketConnectionsActive, socketMessagesTotal } from "../observability/metrics.js";

const SOCKET_RATE_WINDOW_MS = 60 * 1000;
const SOCKET_RATE_MAX_MESSAGES = 20;

function registerPortfolioChatNamespace(namespace, { sessionPrefix, streamChat, mapError, logType }) {
  namespace.on("connection", (socket) => {
    socketConnectionsActive.inc();
    const activeRequests = new Set();
    let windowStart = Date.now();
    let messageCount = 0;

    socket.on("disconnect", () => {
      socketConnectionsActive.dec();
      for (const controller of activeRequests) {
        controller.abort(new Error("Client disconnected"));
      }
      activeRequests.clear();
      conversationManager.clearHistory(`${sessionPrefix}:${socket.id}`).catch(() => {});
    });

    socket.on("chat:message", async (payload = {}) => {
      const requestId =
        typeof payload?.requestId === "string" ? payload.requestId : crypto.randomUUID();

      const now = Date.now();
      if (now - windowStart > SOCKET_RATE_WINDOW_MS) {
        windowStart = now;
        messageCount = 0;
      }
      messageCount += 1;
      if (messageCount > SOCKET_RATE_MAX_MESSAGES) {
        socketMessagesTotal.inc({ status: "rate_limited" });
        socket.emit("chat:error", {
          requestId,
          error: "Too many requests",
          response: "You are sending messages too quickly. Please wait a moment and try again.",
        });
        return;
      }

      const validation = validateChatPayload(payload);
      if (!validation.valid) {
        socketMessagesTotal.inc({ status: "invalid" });
        socket.emit("chat:error", {
          requestId,
          error: validation.error,
          response: validation.response,
        });
        return;
      }

      const startNs = process.hrtime.bigint();
      const sessionId = validation.sessionId || socket.id;
      const abortController = new AbortController();
      activeRequests.add(abortController);
      socket.emit("chat:start", { requestId });

      try {
        const fullResponse = await streamChat(
          validation.message,
          (chunk) => {
            if (!abortController.signal.aborted) {
              socket.emit("chat:chunk", { requestId, chunk });
            }
          },
          sessionId,
          { abortSignal: abortController.signal }
        );

        if (abortController.signal.aborted) {
          return;
        }

        socketMessagesTotal.inc({ status: "ok" });
        socket.emit("chat:done", { requestId, response: fullResponse });

        const durationMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 100) / 100;
        console.log(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: "info",
            type: logType,
            requestId,
            socketId: socket.id,
            durationMs,
          })
        );
      } catch (error) {
        if (abortController.signal.aborted) {
          return;
        }
        socketMessagesTotal.inc({ status: "error" });
        console.error(`${logType} error:`, error);
        socket.emit("chat:error", {
          requestId,
          error: "Stream failed",
          response: mapError(error),
        });
      } finally {
        activeRequests.delete(abortController);
      }
    });
  });
}

/**
 * Initialize public Socket.IO server for streaming portfolio chat responses.
 * No authentication required.
 * - Default namespace "/" -> Udit Kumar Tiwari portfolio
 * - Namespace "/pritika" -> Pritika Kumari portfolio
 */
export const initPublicChatSocket = (httpServer, allowedOrigins) => {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  registerPortfolioChatNamespace(io, {
    sessionPrefix: "udit",
    streamChat: streamPortfolioChat,
    mapError: mapPortfolioError,
    logType: "socket_chat",
  });

  registerPortfolioChatNamespace(io.of("/pritika"), {
    sessionPrefix: "pritika",
    streamChat: streamPritikaPortfolioChat,
    mapError: mapPritikaPortfolioError,
    logType: "pritika_socket_chat",
  });

  return io;
};
