import {
  generateText,
  streamText,
  getGeminiModel,
} from "../llm/geminiAIClient.js";
import { modelConfig } from "../llm/modelConfig.js";
import { conversationManager } from "../memory/conversationMemory.js";
import { portfolioRagIndex, type PortfolioRagEngine } from "../rag/portfolioRag.js";
import { pritikaRagIndex } from "../rag/pritikaRag.js";
import {
  checkPromptSafety,
  getSafeRefusalMessage,
} from "../security/safetyGuard.js";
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

export const mapPortfolioError = (
  error: unknown,
  ownerName: string = "Udit",
  fallbackEmail: string = "rajankumart266@gmail.com"
): string => {
  const message = error instanceof Error ? error.message : String(error ?? "");

  if (message.includes("API key")) {
    return "API configuration issue. Please contact the developer to fix the API setup.";
  }
  if (message.includes("403")) {
    return "API access issue. The API key might need proper permissions or billing setup.";
  }
  if (message.includes("404")) {
    return "API endpoint issue. The service might be temporarily unavailable.";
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
  const refusalMessage = getSafeRefusalMessage(ownerName);

  const scopeSessionId = (sessionId?: string) =>
    sessionId ? `${sessionPrefix}:${sessionId}` : undefined;

  const runChat = async (
    message: string,
    sessionId?: string
  ): Promise<string> => {
    const endTimer = llmRequestDurationSeconds.startTimer({
      provider: "google",
      model: modelConfig.model,
      operation: "invoke",
    });

    const scopedSessionId = scopeSessionId(sessionId);

    try {
      const history = scopedSessionId
        ? await conversationManager.getRecentHistory(scopedSessionId, 6)
        : [];

      if (history.length === 0) {
        const cached = ragEngine.getCachedResponse(message);
        if (cached) {
          llmRequestsTotal.inc({
            provider: "google",
            model: modelConfig.model,
            operation: "invoke",
            status: "cache_hit",
          });
          endTimer();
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
          return cached;
        }
      }

      const { systemPrompt } = ragEngine.buildSystemPrompt(message, history);
      const generationAbort = new AbortController();

      const safetyPromise = checkPromptSafety(message).then((safety) => {
        if (!safety.safe) {
          generationAbort.abort();
        }
        return safety;
      });

      const generationPromise = generateText({
        model: getGeminiModel(),
        system: systemPrompt,
        messages: [...history, { role: "user", content: message }],
        temperature: modelConfig.temperature,
        maxOutputTokens: Math.min(modelConfig.maxOutputTokens, 1024),
        abortSignal: generationAbort.signal,
        providerOptions: {
          google: {
            thinkingConfig: { thinkingBudget: 0 },
          },
        },
        experimental_telemetry: {
          isEnabled: true,
          functionId: functionPrefix,
        },
      }).catch((err) => {
        if (generationAbort.signal.aborted) {
          return null;
        }
        throw err;
      });

      const [safety, generation] = await Promise.all([
        safetyPromise,
        generationPromise,
      ]);

      if (!safety.safe) {
        llmRequestsTotal.inc({
          provider: "google",
          model: modelConfig.model,
          operation: "invoke",
          status: "blocked",
        });
        endTimer();
        return refusalMessage;
      }

      const text = generation?.text ?? "";

      if (history.length === 0 && text) {
        ragEngine.setCachedResponse(message, text);
      }

      if (scopedSessionId && text) {
        await Promise.all([
          conversationManager.addMessage(scopedSessionId, "user", message),
          conversationManager.addMessage(scopedSessionId, "assistant", text),
        ]);
      }

      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation: "invoke",
        status: "ok",
      });
      endTimer();
      return text;
    } catch (error) {
      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation: "invoke",
        status: "error",
      });
      endTimer();
      console.error(`Error in ${functionPrefix}:`, error);
      return mapPortfolioError(error, ownerName, fallbackEmail);
    }
  };

  const streamChat = async (
    message: string,
    onChunk?: (chunk: string) => void,
    sessionId?: string
  ): Promise<string> => {
    const endTimer = llmRequestDurationSeconds.startTimer({
      provider: "google",
      model: modelConfig.model,
      operation: "stream",
    });

    const scopedSessionId = scopeSessionId(sessionId);

    try {
      const history = scopedSessionId
        ? await conversationManager.getRecentHistory(scopedSessionId, 6)
        : [];

      if (history.length === 0) {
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
            operation: "stream",
            status: "cache_hit",
          });
          endTimer();
          return cached;
        }
      }

      const { systemPrompt } = ragEngine.buildSystemPrompt(message, history);
      const streamAbort = new AbortController();

      let safetyResolved = false;
      let isSafe = true;
      const bufferedChunks: string[] = [];

      const safetyPromise = checkPromptSafety(message).then((safety) => {
        safetyResolved = true;
        isSafe = safety.safe;
        if (!isSafe) {
          streamAbort.abort();
        } else if (onChunk && bufferedChunks.length > 0) {
          for (const buffered of bufferedChunks) {
            onChunk(buffered);
          }
          bufferedChunks.length = 0;
        }
        return safety;
      });

      const result = streamText({
        model: getGeminiModel(),
        system: systemPrompt,
        messages: [...history, { role: "user", content: message }],
        temperature: modelConfig.temperature,
        maxOutputTokens: Math.min(modelConfig.maxOutputTokens, 1024),
        abortSignal: streamAbort.signal,
        providerOptions: {
          google: {
            thinkingConfig: { thinkingBudget: 0 },
          },
        },
        experimental_telemetry: {
          isEnabled: true,
          functionId: `${functionPrefix}-stream`,
        },
      });

      let fullResponse = "";

      try {
        for await (const text of result.textStream) {
          if (!text) continue;
          if (streamAbort.signal.aborted) break;

          fullResponse += text;

          if (safetyResolved) {
            if (!isSafe) break;
            if (onChunk) onChunk(text);
          } else {
            bufferedChunks.push(text);
          }
        }
      } catch (streamErr) {
        if (!streamAbort.signal.aborted) {
          throw streamErr;
        }
      }

      const safety = await safetyPromise;
      if (!safety.safe) {
        bufferedChunks.length = 0;
        if (onChunk) {
          onChunk(refusalMessage);
        }
        llmRequestsTotal.inc({
          provider: "google",
          model: modelConfig.model,
          operation: "stream",
          status: "blocked",
        });
        endTimer();
        return refusalMessage;
      }

      if (history.length === 0 && fullResponse) {
        ragEngine.setCachedResponse(message, fullResponse);
      }

      if (scopedSessionId && fullResponse) {
        await Promise.all([
          conversationManager.addMessage(scopedSessionId, "user", message),
          conversationManager.addMessage(
            scopedSessionId,
            "assistant",
            fullResponse
          ),
        ]);
      }

      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation: "stream",
        status: "ok",
      });
      endTimer();
      return fullResponse;
    } catch (error) {
      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation: "stream",
        status: "error",
      });
      endTimer();
      throw error;
    }
  };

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

export const runPritikaPortfolioChat = pritikaPortfolioService.runChat;
export const streamPritikaPortfolioChat = pritikaPortfolioService.streamChat;
export const mapPritikaPortfolioError = pritikaPortfolioService.mapError;
