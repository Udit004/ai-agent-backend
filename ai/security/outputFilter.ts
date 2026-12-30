import { CANARY_MARKERS } from "./prompts.js";

export interface OutputFilterOptions {
  systemPrompt?: string;
  canaries?: readonly string[];
  minVerbatimLength?: number;
}

export interface FilterStepResult {
  blocked: boolean;
  safeText: string;
  reason?: string;
}

const DEFAULT_MIN_VERBATIM_LENGTH = 48;

function extractSystemSubstrings(
  systemPrompt: string,
  minLength: number
): string[] {
  const candidates = new Set<string>();
  // Only inspect confidential instruction lines (exclude public identityAnchor line 1 and retrieved context facts)
  const instructionsOnly =
    systemPrompt.split(/RETRIEVED PORTFOLIO CONTEXT:/i)[0] ?? systemPrompt;
  const lines = instructionsOnly
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length >= minLength &&
        !/^You are .+?'s AI assistant on their portfolio website/i.test(line) &&
        !line.includes("I can only help with questions about")
    );

  for (const line of lines) {
    // Skip retrieved context headings/content markers if short; check instruction lines
    if (line.length >= minLength) {
      candidates.add(line.toLowerCase());
      // Also index a sliding window of minLength slices so partial line leaks are caught
      for (let i = 0; i <= line.length - minLength; i += 16) {
        candidates.add(line.slice(i, i + minLength).toLowerCase());
      }
      if (line.length > minLength) {
        candidates.add(line.slice(-minLength).toLowerCase());
      }
    }
  }

  return Array.from(candidates);
}

export function createOutputFilter(options: OutputFilterOptions = {}) {
  const canaries = (options.canaries ?? CANARY_MARKERS)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  const minVerbatimLength =
    options.minVerbatimLength ?? DEFAULT_MIN_VERBATIM_LENGTH;
  const verbatimSlices = options.systemPrompt
    ? extractSystemSubstrings(options.systemPrompt, minVerbatimLength)
    : [];

  const maxCanaryLen = canaries.reduce((max, c) => Math.max(max, c.length), 0);
  const maxPatternLen = Math.max(
    maxCanaryLen,
    verbatimSlices.length > 0 ? minVerbatimLength : 0
  );
  const holdbackSize = maxPatternLen > 1 ? maxPatternLen - 1 : 0;

  let pending = "";
  let blocked = false;

  const inspectBuffer = (text: string): string | undefined => {
    const lower = text.toLowerCase();

    for (const canary of canaries) {
      if (lower.includes(canary)) {
        return "canary_leak";
      }
    }

    for (const slice of verbatimSlices) {
      if (lower.includes(slice)) {
        return "system_prompt_leak";
      }
    }

    return undefined;
  };

  const push = (chunk: string): FilterStepResult => {
    if (blocked) {
      return { blocked: true, safeText: "", reason: "already_blocked" };
    }

    if (!chunk) {
      return { blocked: false, safeText: "" };
    }

    pending += chunk;
    const violation = inspectBuffer(pending);
    if (violation) {
      blocked = true;
      pending = "";
      return { blocked: true, safeText: "", reason: violation };
    }

    if (pending.length <= holdbackSize) {
      return { blocked: false, safeText: "" };
    }

    const emitEnd = pending.length - holdbackSize;
    const safeText = pending.slice(0, emitEnd);
    pending = pending.slice(emitEnd);
    return { blocked: false, safeText };
  };

  const flush = (): FilterStepResult => {
    if (blocked) {
      return { blocked: true, safeText: "", reason: "already_blocked" };
    }

    const violation = inspectBuffer(pending);
    if (violation) {
      blocked = true;
      pending = "";
      return { blocked: true, safeText: "", reason: violation };
    }

    const safeText = pending;
    pending = "";
    return { blocked: false, safeText };
  };

  return { push, flush };
}

export function containsLeakedOutput(
  text: string,
  options: OutputFilterOptions = {}
): boolean {
  const filter = createOutputFilter(options);
  const step = filter.push(text);
  if (step.blocked) return true;
  const end = filter.flush();
  return end.blocked;
}
