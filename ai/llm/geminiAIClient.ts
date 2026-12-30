import * as ai from "ai";
import { wrapAISDK } from "langsmith/experimental/vercel";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";
import { modelConfig } from "./modelConfig.js";

// Keep LangSmith REST tracing active even when OTEL_ENABLED=true is used for Tempo.
process.env.LANGSMITH_TRACING_MODE ||= "langsmith";

export const { generateText, streamText } = wrapAISDK(ai);

let cachedProvider: ReturnType<typeof createGoogleGenerativeAI> | null = null;

function getGoogleProvider() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in environment variables.");
  }

  if (!cachedProvider) {
    cachedProvider = createGoogleGenerativeAI({ apiKey });
  }

  return cachedProvider;
}

export function getGeminiModel(modelId: string = modelConfig.model): LanguageModel {
  return getGoogleProvider()(modelId);
}
