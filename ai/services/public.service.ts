import { modelConfig } from "../llm/modelConfig.js";
import { conversationManager } from "../memory/conversationMemory.js";
import { portfolioRagIndex, type PortfolioRagEngine } from "../rag/portfolioRag.js";
import { pritikaRagIndex } from "../rag/pritikaRag.js";
import { generateGuardedStream } from "../security/generate.js";
import {
  llmRequestsTotal,
  llmRequestDurationSeconds,
} from "../../observability/metrics.js";

interface PortfolioServiceOptions {
  ragEngine: PortfolioRagEngine;
  sessionPrefix: string;
  ownerName: string;
  functionPrefix: string;
  fallbackEmail: string;
}

export interface PortfolioChatCallOptions {
  abortSignal?: AbortSignal;
  fileText?: string;
}

export const mapPortfolioError = (
  error: unknown,
  ownerName: string = "Udit",
  fallbackEmail: string = "rajankumart266@gmail.com"
): string => {
  const message = error instanceof Error ? error.message : String(error ?? "");

  if (message.includes("API key")) {
    return "Service configuration issue. Please try again later.";
  }
  if (message.includes("429")) {
    return "Rate limit exceeded. Please try again later.";
  }
  if (message.includes("SAFETY")) {
    return "Response was blocked by safety filters. Please rephrase your message.";
  }
  return `I'm having trouble connecting right now. Feel free to ask me anything else, or you can reach out to ${ownerName} directly at ${fallbackEmail}!`;
};

function createPortfolioChatService(options: PortfolioServiceOptions) {
  const { ragEngine, sessionPrefix, ownerName, functionPrefix, fallbackEmail } =
    options;

  const scopeSessionId = (sessionId?: string) =>
    sessionId ? `${sessionPrefix}:${sessionId}` : undefined;

  const executeChat = async (
    operation: "invoke" | "stream",
    message: string,
    onChunk?: (chunk: string) => void,
    sessionId?: string,
    callOptions: PortfolioChatCallOptions = {}
  ): Promise<string> => {
    const endTimer = llmRequestDurationSeconds.startTimer({
      provider: "google",
      model: modelConfig.model,
      operation,
    });

    const scopedSessionId = scopeSessionId(sessionId);

    try {
      const history = scopedSessionId
        ? await conversationManager.getRecentHistory(scopedSessionId, 6)
        : [];

      if (history.length === 0 && !callOptions.fileText) {
        const cached = ragEngine.getCachedResponse(message);
        if (cached) {
          if (onChunk) {
            onChunk(cached);
          }
          if (scopedSessionId) {
            await Promise.all([
              conversationManager.addMessage(scopedSessionId, "user", message),
              conversationManager.addMessage(
                scopedSessionId,
                "assistant",
                cached
              ),
            ]);
          }
          llmRequestsTotal.inc({
            provider: "google",
            model: modelConfig.model,
            operation,
            status: "cache_hit",
          });
          endTimer();
          return cached;
        }
      }

      const { systemPrompt } = ragEngine.buildSystemPrompt(message, history);

      const result = await generateGuardedStream({
        message,
        history,
        systemPrompt,
        ownerName,
        fileText: callOptions.fileText,
        onChunk,
        abortSignal: callOptions.abortSignal,
        functionPrefix,
      });

      if (result.status === "aborted") {
        llmRequestsTotal.inc({
          provider: "google",
          model: modelConfig.model,
          operation,
          status: "aborted",
        });
        endTimer();
        return "";
      }

      if (result.status === "blocked" || result.status === "filtered") {
        llmRequestsTotal.inc({
          provider: "google",
          model: modelConfig.model,
          operation,
          status: "blocked",
        });
        endTimer();
        return result.text;
      }

      if (history.length === 0 && !callOptions.fileText && result.text) {
        ragEngine.setCachedResponse(message, result.text);
      }

      if (scopedSessionId && result.text) {
        await Promise.all([
          conversationManager.addMessage(scopedSessionId, "user", message),
          conversationManager.addMessage(
            scopedSessionId,
            "assistant",
            result.text
          ),
        ]);
      }

      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation,
        status: "ok",
      });
      endTimer();
      return result.text;
    } catch (error) {
      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation,
        status: "error",
      });
      endTimer();
      if (operation === "invoke") {
        console.error(`Error in ${functionPrefix}:`, error);
        return mapPortfolioError(error, ownerName, fallbackEmail);
      }
      throw error;
    }
  };

  const runChat = (
    message: string,
    sessionId?: string,
    callOptions?: PortfolioChatCallOptions
  ) => executeChat("invoke", message, undefined, sessionId, callOptions);

  const streamChat = (
    message: string,
    onChunk?: (chunk: string) => void,
    sessionId?: string,
    callOptions?: PortfolioChatCallOptions
  ) => executeChat("stream", message, onChunk, sessionId, callOptions);

  const mapError = (error: unknown) =>
    mapPortfolioError(error, ownerName, fallbackEmail);

  return { runChat, streamChat, mapError };
}

const uditPortfolioService = createPortfolioChatService({
  ragEngine: portfolioRagIndex,
  sessionPrefix: "udit",
  ownerName: "Udit Kumar Tiwari",
  functionPrefix: "portfolio-chat",
  fallbackEmail: "rajankumart266@gmail.com",
});

const pritikaPortfolioService = createPortfolioChatService({
  ragEngine: pritikaRagIndex,
  sessionPrefix: "pritika",
  ownerName: "Pritika Kumari",
  functionPrefix: "pritika-portfolio-chat",
  fallbackEmail: "pritikakumaree96@gmail.com",
});

export const runPortfolioChat = uditPortfolioService.runChat;
export const streamPortfolioChat = uditPortfolioService.streamChat;
export const mapUditPortfolioError = uditPortfolioService.mapError;

export const runPritikaPortfolioChat = pritikaPortfolioService.runChat;
export const streamPritikaPortfolioChat = pritikaPortfolioService.streamChat;
export const mapPritikaPortfolioError = pritikaPortfolioService.mapError;
