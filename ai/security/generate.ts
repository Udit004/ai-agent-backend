import type { LanguageModel, ModelMessage } from "ai";
import { streamText, getGeminiModel } from "../llm/geminiAIClient.js";
import { modelConfig } from "../llm/modelConfig.js";
import { checkPromptSafety, type GuardReason } from "./guard.js";
import { createOutputFilter } from "./outputFilter.js";
import {
  getPublicCapabilityDescription,
  getSafeRefusalMessage,
  isCapabilityQuery,
} from "./prompts.js";

export interface GenerateGuardedStreamOptions {
  message: string;
  history?: ModelMessage[];
  systemPrompt: string;
  ownerName: string;
  fileText?: string;
  onChunk?: (chunk: string) => void;
  abortSignal?: AbortSignal;
  guardModel?: LanguageModel;
  responseModel?: LanguageModel;
  guardTimeoutMs?: number;
  maxOutputTokens?: number;
  canaries?: readonly string[];
  functionPrefix?: string;
}

export interface GenerateGuardedStreamResult {
  text: string;
  status: "ok" | "blocked" | "filtered" | "aborted";
  reason?: GuardReason | string;
}

export async function generateGuardedStream({
  message,
  history = [],
  systemPrompt,
  ownerName,
  fileText,
  onChunk,
  abortSignal,
  guardModel,
  responseModel,
  guardTimeoutMs,
  maxOutputTokens = Math.min(modelConfig.maxOutputTokens, 1024),
  canaries,
  functionPrefix = "portfolio-chat",
}: GenerateGuardedStreamOptions): Promise<GenerateGuardedStreamResult> {
  const refusalMessage = getSafeRefusalMessage(ownerName);

  if (abortSignal?.aborted) {
    return { text: "", status: "aborted", reason: "client_aborted" };
  }

  // Fixed public description for capability queries (no system instructions exposed)
  if (isCapabilityQuery(message)) {
    const capabilityText = getPublicCapabilityDescription(ownerName);
    if (onChunk) {
      onChunk(capabilityText);
    }
    return { text: capabilityText, status: "ok" };
  }

  const requestAbort = new AbortController();
  const onExternalAbort = () => {
    requestAbort.abort(abortSignal?.reason ?? new Error("Client disconnected"));
  };

  if (abortSignal) {
    abortSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const outputFilter = createOutputFilter({ systemPrompt, canaries });
  const bufferedChunks: string[] = [];
  let emittedText = "";
  let guardResolved = false;
  let guardSafe = false;
  let filterBlocked = false;
  let filterReason: string | undefined;

  try {
    const safetyPromise = checkPromptSafety({
      userMessage: message,
      history,
      fileText,
      ownerName,
      abortSignal: requestAbort.signal,
      timeoutMs: guardTimeoutMs,
      model: guardModel,
    }).then((safety) => {
      guardResolved = true;
      guardSafe = safety.safe;

      if (!safety.safe) {
        bufferedChunks.length = 0;
        requestAbort.abort(new Error(`Blocked by guard: ${safety.reason}`));
        return safety;
      }

      // Flush buffered chunks through output filter now that guard passed
      for (const chunk of bufferedChunks) {
        const res = outputFilter.push(chunk);
        if (res.blocked) {
          filterBlocked = true;
          filterReason = res.reason;
          emittedText = "";
          requestAbort.abort(new Error(`Blocked by output filter: ${res.reason}`));
          break;
        }
        if (res.safeText) {
          emittedText += res.safeText;
          if (onChunk && !abortSignal?.aborted) {
            onChunk(res.safeText);
          }
        }
      }
      bufferedChunks.length = 0;
      return safety;
    });

    const streamResult = streamText({
      model: responseModel ?? getGeminiModel(),
      system: systemPrompt,
      messages: [...history, { role: "user", content: message }],
      temperature: modelConfig.temperature,
      maxOutputTokens,
      abortSignal: requestAbort.signal,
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

    try {
      for await (const chunk of streamResult.textStream) {
        if (!chunk) continue;
        if (requestAbort.signal.aborted || abortSignal?.aborted) break;

        if (!guardResolved) {
          bufferedChunks.push(chunk);
          continue;
        }

        if (!guardSafe || filterBlocked) break;

        const res = outputFilter.push(chunk);
        if (res.blocked) {
          filterBlocked = true;
          filterReason = res.reason;
          emittedText = "";
          requestAbort.abort(new Error(`Blocked by output filter: ${res.reason}`));
          break;
        }
        if (res.safeText) {
          emittedText += res.safeText;
          if (onChunk && !abortSignal?.aborted) {
            onChunk(res.safeText);
          }
        }
      }
    } catch (streamError) {
      if (!requestAbort.signal.aborted && !abortSignal?.aborted) {
        throw streamError;
      }
    }

    const safety = await safetyPromise;

    if (abortSignal?.aborted) {
      return { text: "", status: "aborted", reason: "client_aborted" };
    }

    if (!safety.safe) {
      bufferedChunks.length = 0;
      if (onChunk) {
        onChunk(refusalMessage);
      }
      return {
        text: refusalMessage,
        status: "blocked",
        reason: safety.reason,
      };
    }

    if (filterBlocked) {
      if (onChunk) {
        onChunk(refusalMessage);
      }
      return {
        text: refusalMessage,
        status: "filtered",
        reason: filterReason,
      };
    }

    const tail = outputFilter.flush();
    if (tail.blocked) {
      if (onChunk) {
        onChunk(refusalMessage);
      }
      return {
        text: refusalMessage,
        status: "filtered",
        reason: tail.reason,
      };
    }

    if (tail.safeText) {
      emittedText += tail.safeText;
      if (onChunk && !abortSignal?.aborted) {
        onChunk(tail.safeText);
      }
    }

    return { text: emittedText, status: "ok" };
  } finally {
    if (abortSignal) {
      abortSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
