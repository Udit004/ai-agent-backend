import crypto from "node:crypto";
import { Server } from "socket.io";
import { streamPortfolioChat, mapPortfolioError } from "../ai/services/public.service.js";
import { conversationManager } from "../ai/memory/conversationMemory.js";
import { socketConnectionsActive, socketMessagesTotal } from "../observability/metrics.js";

const MAX_MESSAGE_LENGTH = 2000;

/**
 * Initialize public Socket.IO server for streaming portfolio chat responses.
 * No authentication required.
 */
export const initPublicChatSocket = (httpServer, allowedOrigins) => {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    socketConnectionsActive.inc();
    socket.on("disconnect", () => {
      socketConnectionsActive.dec();
      conversationManager.clearHistory(socket.id).catch(() => {});
    });

    socket.on("chat:message", async (payload = {}) => {
      const requestId = payload.requestId || crypto.randomUUID();
      const message = payload.message;

      if (!message || typeof message !== "string" || message.trim().length === 0) {
        socketMessagesTotal.inc({ status: "invalid" });
        socket.emit("chat:error", {
          requestId,
          error: "Message is required",
          response: "Please provide a message to chat with me!",
        });
        return;
      }

      if (message.length > MAX_MESSAGE_LENGTH) {
        socketMessagesTotal.inc({ status: "invalid" });
        socket.emit("chat:error", {
          requestId,
          error: "Message too long",
          response: "Your message is too long. Please keep it under 2000 characters.",
        });
        return;
      }

      const startNs = process.hrtime.bigint();
      const sessionId = payload.sessionId || socket.id;
      socket.emit("chat:start", { requestId });

      try {
        const fullResponse = await streamPortfolioChat(
          message,
          (chunk) => {
            socket.emit("chat:chunk", { requestId, chunk });
          },
          sessionId
        );

        socketMessagesTotal.inc({ status: "ok" });
        socket.emit("chat:done", { requestId, response: fullResponse });

        const durationMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 100) / 100;
        console.log(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: "info",
            type: "socket_chat",
            requestId,
            socketId: socket.id,
            durationMs,
          })
        );
      } catch (error) {
        socketMessagesTotal.inc({ status: "error" });
        console.error("Portfolio socket chat error:", error);
        socket.emit("chat:error", {
          requestId,
          error: "Stream failed",
          response: mapPortfolioError(error),
        });
      }
    });
  });

  return io;
};
