import {
  generateText,
  streamText,
  getGeminiModel,
} from "../llm/geminiAIClient.js";
import { modelConfig } from "../llm/modelConfig.js";
import { conversationManager } from "../memory/conversationMemory.js";
import {
  buildPortfolioSystemPrompt,
  getCachedPortfolioResponse,
  setCachedPortfolioResponse,
} from "../rag/portfolioRag.js";
import {
  checkPromptSafety,
  SAFE_REFUSAL_MESSAGE,
} from "../security/safetyGuard.js";
import {
  llmRequestsTotal,
  llmRequestDurationSeconds,
} from "../../observability/metrics.js";

export const mapPortfolioError = (error: unknown): string => {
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
  return "I'm having trouble connecting right now. Feel free to ask me anything else, or you can reach out to Udit directly at rajankumart266@gmail.com!";
};

export const runPortfolioChat = async (
  message: string,
  sessionId?: string
): Promise<string> => {
  const endTimer = llmRequestDurationSeconds.startTimer({
    provider: "google",
    model: modelConfig.model,
    operation: "invoke",
  });

  try {
    const history = sessionId
      ? await conversationManager.getRecentHistory(sessionId, 6)
      : [];

    if (history.length === 0) {
      const cached = getCachedPortfolioResponse(message);
      if (cached) {
        llmRequestsTotal.inc({
          provider: "google",
          model: modelConfig.model,
          operation: "invoke",
          status: "cache_hit",
        });
        endTimer();
        if (sessionId) {
          await Promise.all([
            conversationManager.addMessage(sessionId, "user", message),
            conversationManager.addMessage(sessionId, "assistant", cached),
          ]);
        }
        return cached;
      }
    }

    const { systemPrompt } = buildPortfolioSystemPrompt(message, history);
    const generationAbort = new AbortController();

    // Run lightweight safety check and main RAG generation in parallel.
    // Abort generation immediately if safety check fails.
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
        functionId: "portfolio-chat",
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
      return SAFE_REFUSAL_MESSAGE;
    }

    const text = generation?.text ?? "";

    if (history.length === 0 && text) {
      setCachedPortfolioResponse(message, text);
    }

    if (sessionId && text) {
      await Promise.all([
        conversationManager.addMessage(sessionId, "user", message),
        conversationManager.addMessage(sessionId, "assistant", text),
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
    console.error("Error in portfolio chat:", error);
    return mapPortfolioError(error);
  }
};

export const streamPortfolioChat = async (
  message: string,
  onChunk?: (chunk: string) => void,
  sessionId?: string
): Promise<string> => {
  const endTimer = llmRequestDurationSeconds.startTimer({
    provider: "google",
    model: modelConfig.model,
    operation: "stream",
  });

  try {
    const history = sessionId
      ? await conversationManager.getRecentHistory(sessionId, 6)
      : [];

    if (history.length === 0) {
      const cached = getCachedPortfolioResponse(message);
      if (cached) {
        if (onChunk) {
          onChunk(cached);
        }
        if (sessionId) {
          await Promise.all([
            conversationManager.addMessage(sessionId, "user", message),
            conversationManager.addMessage(sessionId, "assistant", cached),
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

    const { systemPrompt } = buildPortfolioSystemPrompt(message, history);
    const streamAbort = new AbortController();

    // Launch lightweight safety check and main RAG stream in parallel.
    // Hold/buffer chunks until safety resolves; abort stream if unsafe.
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
        functionId: "portfolio-chat-stream",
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
        onChunk(SAFE_REFUSAL_MESSAGE);
      }
      llmRequestsTotal.inc({
        provider: "google",
        model: modelConfig.model,
        operation: "stream",
        status: "blocked",
      });
      endTimer();
      return SAFE_REFUSAL_MESSAGE;
    }

    if (history.length === 0 && fullResponse) {
      setCachedPortfolioResponse(message, fullResponse);
    }

    if (sessionId && fullResponse) {
      await Promise.all([
        conversationManager.addMessage(sessionId, "user", message),
        conversationManager.addMessage(sessionId, "assistant", fullResponse),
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
