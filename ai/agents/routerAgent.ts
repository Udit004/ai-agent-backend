import { Output } from "ai";
import { z } from "zod";
import { generateText, getGeminiModel } from "../llm/geminiAIClient.js";
import { routerPrompts } from "../prompts/index.js";

export type AgentRoute = "weather" | "general";

const routerOutputSchema = z.object({
  agents: z.array(z.enum(["weather", "general"])).min(1),
});

export const routerAgent = async (
  userPrompt: string
): Promise<AgentRoute[]> => {
  try {
    const { output } = await generateText({
      model: getGeminiModel(),
      system: routerPrompts.systemPrompt,
      prompt: userPrompt,
      temperature: 0,
      output: Output.object({ schema: routerOutputSchema }),
      providerOptions: {
        google: {
          thinkingConfig: { thinkingBudget: 0 },
        },
      },
      experimental_telemetry: { isEnabled: true, functionId: "router-agent" },
    });

    return output.agents;
  } catch (error) {
    console.log("Router structured output failed, defaulting to general", error);
    return ["general"];
  }
};
