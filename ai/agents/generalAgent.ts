import type { ModelMessage } from "ai";
import {
  generateText,
  streamText,
  getGeminiModel,
} from "../llm/geminiAIClient.js";
import { modelConfig } from "../llm/modelConfig.js";

function buildMessages(
  prompt: string,
  history: ModelMessage[] = []
): ModelMessage[] {
  return [...history, { role: "user", content: prompt }];
}

export const generalAgent = async (
  prompt: string,
  history: ModelMessage[] = []
): Promise<string> => {
  const { text } = await generateText({
    model: getGeminiModel(),
    system: modelConfig.systemPrompt,
    messages: buildMessages(prompt, history),
    temperature: modelConfig.temperature,
    maxOutputTokens: modelConfig.maxOutputTokens,
    experimental_telemetry: { isEnabled: true, functionId: "general-agent" },
  });

  return text;
};

export const streamGeneralAgent = (
  prompt: string,
  history: ModelMessage[] = []
) => {
  return streamText({
    model: getGeminiModel(),
    system: modelConfig.systemPrompt,
    messages: buildMessages(prompt, history),
    temperature: modelConfig.temperature,
    maxOutputTokens: modelConfig.maxOutputTokens,
    experimental_telemetry: {
      isEnabled: true,
      functionId: "general-agent-stream",
    },
  });
};
