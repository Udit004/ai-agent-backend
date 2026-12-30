import { isStepCount, type ModelMessage } from "ai";
import { routerAgent, type AgentRoute } from "../agents/routerAgent.js";
import { generalAgent, streamGeneralAgent } from "../agents/generalAgent.js";
import {
  generateText,
  streamText,
  getGeminiModel,
} from "../llm/geminiAIClient.js";
import { modelConfig } from "../llm/modelConfig.js";
import { tools } from "../tools/index.js";
import { weatherPrompts } from "../prompts/index.js";

export interface WeatherCityData {
  city: string;
  data: unknown;
}

export interface AIEngineResult {
  success: true;
  agents: AgentRoute[];
  response: string;
  data?: WeatherCityData[] | { weather: WeatherCityData[]; general: string };
}

export interface StreamAIEngineCallbacks {
  onAgents?: (agents: AgentRoute[]) => void;
  onToolCall?: (toolName: string, args: unknown) => void;
  onChunk?: (chunk: string) => void;
  onComplete?: (
    fullResponse: string,
    agents: AgentRoute[],
    data?: AIEngineResult["data"]
  ) => Promise<void> | void;
  onError?: (error: Error) => void;
}

interface WeatherAgentResult {
  response: string;
  data: WeatherCityData[];
}

const WEATHER_COMBINED_SYSTEM_PROMPT = `${weatherPrompts.systemPrompt}\n\nAfter receiving tool results, follow these response guidelines:\n${weatherPrompts.interpretationPrompt}`;

async function processWeatherAgent(
  prompt: string,
  history: ModelMessage[] = [],
  onToolCall?: (toolName: string, args: unknown) => void
): Promise<WeatherAgentResult> {
  const result = await generateText({
    model: getGeminiModel(),
    system: WEATHER_COMBINED_SYSTEM_PROMPT,
    messages: [...history, { role: "user", content: prompt }],
    tools: { getWeather: tools.getWeather },
    stopWhen: isStepCount(5),
    temperature: modelConfig.temperature,
    maxOutputTokens: modelConfig.maxOutputTokens,
    experimental_telemetry: { isEnabled: true, functionId: "weather-agent" },
    onStepFinish: ({ toolCalls }) => {
      if (onToolCall && toolCalls?.length) {
        for (const call of toolCalls) {
          onToolCall(call.toolName, call.input);
        }
      }
    },
  });

  const allWeatherData: WeatherCityData[] = [];
  for (const step of result.steps) {
    for (const toolResult of step.toolResults) {
      if (toolResult.toolName === "getWeather") {
        const input = toolResult.input as { location?: string } | undefined;
        allWeatherData.push({
          city: input?.location ?? "unknown",
          data: toolResult.output,
        });
      }
    }
  }

  return {
    response: result.text || "Weather tool was not triggered.",
    data: allWeatherData,
  };
}

async function combineResponses(
  prompt: string,
  weatherResponse: string,
  generalResponse: string
): Promise<string> {
  const { text } = await generateText({
    model: getGeminiModel(),
    system: `You are a helpful assistant that combines multiple responses into one coherent answer.

Guidelines:
- Merge the information naturally
- Don't repeat yourself
- Keep it conversational
- Maintain all important details from both responses
- Use emojis naturally`,
    prompt: `User asked: "${prompt}"

Weather Agent Response:
${weatherResponse}

General Agent Response:
${generalResponse}`,
    temperature: modelConfig.temperature,
    maxOutputTokens: modelConfig.maxOutputTokens,
    experimental_telemetry: { isEnabled: true, functionId: "combine-responses" },
  });

  return text;
}

export const runAIEngine = async (
  prompt: string,
  history: ModelMessage[] | Promise<ModelMessage[]> = []
): Promise<AIEngineResult> => {
  const [routes, resolvedHistory] = await Promise.all([
    routerAgent(prompt),
    Promise.resolve(history),
  ]);
  const runWeather = routes.includes("weather");
  const runGeneral = routes.includes("general");

  const [weatherResult, generalResult] = await Promise.all([
    runWeather
      ? processWeatherAgent(prompt, resolvedHistory)
      : Promise.resolve(null),
    runGeneral ? generalAgent(prompt, resolvedHistory) : Promise.resolve(null),
  ]);

  if (weatherResult && generalResult !== null) {
    const combined = await combineResponses(
      prompt,
      weatherResult.response,
      generalResult
    );
    return {
      success: true,
      agents: ["weather", "general"],
      response: combined,
      data: {
        weather: weatherResult.data,
        general: generalResult,
      },
    };
  }

  if (weatherResult) {
    return {
      success: true,
      agents: ["weather"],
      response: weatherResult.response,
      data: weatherResult.data,
    };
  }

  return {
    success: true,
    agents: ["general"],
    response: generalResult ?? "",
  };
};

export const streamAIEngine = async (
  prompt: string,
  history: ModelMessage[] | Promise<ModelMessage[]> = [],
  callbacks: StreamAIEngineCallbacks = {}
): Promise<void> => {
  try {
    const [routes, resolvedHistory] = await Promise.all([
      routerAgent(prompt),
      Promise.resolve(history),
    ]);
    callbacks.onAgents?.(routes);

    const runWeather = routes.includes("weather");
    const runGeneral = routes.includes("general");

    // Fast single-agent general streaming path
    if (runGeneral && !runWeather) {
      const result = streamGeneralAgent(prompt, resolvedHistory);
      let fullResponse = "";
      for await (const chunk of result.textStream) {
        fullResponse += chunk;
        callbacks.onChunk?.(chunk);
      }
      await callbacks.onComplete?.(fullResponse, ["general"]);
      return;
    }

    // Weather or hybrid: run tool-enabled / parallel orchestration, then stream final text
    const [weatherResult, generalResult] = await Promise.all([
      runWeather
        ? processWeatherAgent(prompt, resolvedHistory, callbacks.onToolCall)
        : Promise.resolve(null),
      runGeneral ? generalAgent(prompt, resolvedHistory) : Promise.resolve(null),
    ]);

    if (weatherResult && generalResult !== null) {
      const stream = streamText({
        model: getGeminiModel(),
        system: `You are a helpful assistant that combines multiple responses into one coherent answer.

Guidelines:
- Merge the information naturally
- Don't repeat yourself
- Keep it conversational
- Maintain all important details from both responses
- Use emojis naturally`,
        prompt: `User asked: "${prompt}"

Weather Agent Response:
${weatherResult.response}

General Agent Response:
${generalResult}`,
        temperature: modelConfig.temperature,
        maxOutputTokens: modelConfig.maxOutputTokens,
        experimental_telemetry: {
          isEnabled: true,
          functionId: "combine-responses-stream",
        },
      });

      let fullResponse = "";
      for await (const chunk of stream.textStream) {
        fullResponse += chunk;
        callbacks.onChunk?.(chunk);
      }

      await callbacks.onComplete?.(fullResponse, ["weather", "general"], {
        weather: weatherResult.data,
        general: generalResult,
      });
      return;
    }

    const finalResponse = weatherResult?.response ?? generalResult ?? "";
    if (finalResponse) {
      callbacks.onChunk?.(finalResponse);
    }
    await callbacks.onComplete?.(
      finalResponse,
      weatherResult ? ["weather"] : ["general"],
      weatherResult?.data
    );
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    callbacks.onError?.(err);
  }
};
