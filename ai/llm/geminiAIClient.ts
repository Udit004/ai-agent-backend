import * as ai from "ai";
import { wrapAISDK } from "langsmith/experimental/vercel";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";
import { modelConfig } from "./modelConfig.js";

// Keep LangSmith REST tracing active even when OTEL_ENABLED=true is used for Tempo.
process.env.LANGSMITH_TRACING_MODE ||= "langsmith";

const shouldTraceWithLangSmith =
  process.env.LANGSMITH_TRACING === "true" &&
  Boolean(process.env.LANGSMITH_API_KEY?.trim());

const sdk = shouldTraceWithLangSmith ? wrapAISDK(ai) : ai;

export const { generateText, streamText } = sdk;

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
