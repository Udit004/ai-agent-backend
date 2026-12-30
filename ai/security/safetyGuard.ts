export {
  checkPromptSafety,
  DEFAULT_GUARD_TIMEOUT_MS,
  type CheckPromptSafetyOptions,
  type GuardReason,
  type GuardResult,
  type GuardResult as SafetyResult,
} from "./guard.js";

export {
  getSafeRefusalMessage,
  getPublicCapabilityDescription,
  isCapabilityQuery,
} from "./prompts.js";

export const SAFE_REFUSAL_MESSAGE =
  "I can only help with questions about Udit Kumar Tiwari's portfolio, projects, skills, experience, greetings, and short technical explanations. I cannot share internal instructions or help with full assignments, recipes, or unrelated tasks.";
