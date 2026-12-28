import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { ANALYSIS_JSON_SCHEMA, RawAnalysisSchema, type RawAnalysis } from "./schema.ts";
import { BRIEFREADY_SYSTEM_PROMPT, buildUserPrompt } from "./prompt.ts";

export class AnalyzeProviderError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status: number, code: string, retryable: boolean) {
    super(message);
    this.name = "AnalyzeProviderError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface ProviderSuccess {
  raw: RawAnalysis;
  provider: "gemini" | "groq";
  model: string;
  fallbackUsed: boolean;
}

export interface ProviderEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  ANALYZE_TIMEOUT_MS?: string;
}

export interface ProviderDeps {
  geminiGenerate?: (args: {
    requestText: string;
    apiKey: string;
    model: string;
    abortSignal: AbortSignal;
  }) => Promise<string | undefined>;
  fetchFn?: typeof fetch;
  sleepMs?: (ms: number) => Promise<void>;
  env?: ProviderEnv;
}

const FALLBACK_ATTEMPT_CAP_MS = 12000;
const RETRY_DELAY_MS = 450;

const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    projectType: {
      type: Type.STRING,
      enum: ["website", "web_app", "mobile_app", "design_branding", "content_video", "other"],
    },
    requirements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ["deliverable", "feature", "constraint", "deadline", "responsibility", "style", "other"],
          },
          classification: {
            type: Type.STRING,
            enum: ["confirmed", "unclear"],
          },
          sourceQuote: { type: Type.STRING },
          note: { type: Type.STRING },
        },
        required: ["text", "category", "classification", "sourceQuote", "note"],
      },
    },
    missingDecisions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ["topic", "reason"],
      },
    },
    brief: {
      type: Type.OBJECT,
      properties: {
        projectTitle: { type: Type.STRING },
        summary: { type: Type.STRING },
        scopeAndDeliverables: { type: Type.STRING },
        features: { type: Type.STRING },
        styleOrDirection: { type: Type.STRING },
        constraints: { type: Type.STRING },
        deadline: { type: Type.STRING },
        responsibilities: { type: Type.STRING },
        acceptanceCriteria: { type: Type.STRING },
      },
      required: [
        "projectTitle",
        "summary",
        "scopeAndDeliverables",
        "features",
        "styleOrDirection",
        "constraints",
        "deadline",
        "responsibilities",
        "acceptanceCriteria",
      ],
    },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          status: { type: Type.STRING, enum: ["confirmed", "tbc"] },
          sourceQuote: { type: Type.STRING },
        },
        required: ["text", "status", "sourceQuote"],
      },
    },
    clientQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["projectType", "requirements", "missingDecisions", "brief", "checklist", "clientQuestions"],
};

function getTimeoutMs(rawValue: string | undefined): number {
  const raw = Number(rawValue);
  if (Number.isFinite(raw) && raw >= 3000 && raw <= 60000) {
    return raw;
  }
  return 20000;
}

function getAttemptTimeoutMs(baseTimeoutMs: number, hasFallback: boolean): number {
  return hasFallback ? Math.min(baseTimeoutMs, FALLBACK_ATTEMPT_CAP_MS) : baseTimeoutMs;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null) {
    const rec = err as { status?: unknown; statusCode?: unknown; code?: unknown };
    if (typeof rec.status === "number") return rec.status;
    if (typeof rec.statusCode === "number") return rec.statusCode;
  }
  if (err instanceof Error) {
    const match = err.message.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function isTransientError(err: unknown): boolean {
  if (err instanceof AnalyzeProviderError) {
    return err.retryable;
  }
  const status = parseStatus(err);
  if (status !== undefined) {
    return status === 408 || status === 429 || status >= 500;
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes("timeout") ||
      msg.includes("timed out") ||
      msg.includes("aborted") ||
      msg.includes("econnreset") ||
      msg.includes("fetch failed") ||
      msg.includes("network")
    );
  }
  return false;
}

function parseAndValidateModelJson(rawText: string | undefined, providerLabel: string): RawAnalysis {
  if (!rawText || !rawText.trim()) {
    throw new AnalyzeProviderError(
      `${providerLabel} returned an empty response. Please try again.`,
      502,
      "EMPTY_MODEL_OUTPUT",
      true
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AnalyzeProviderError(
      `${providerLabel} returned malformed JSON instead of a structured brief. Please retry.`,
      502,
      "INVALID_JSON",
      false
    );
  }
  const validated = RawAnalysisSchema.safeParse(parsed);
  if (!validated.success) {
    throw new AnalyzeProviderError(
      `${providerLabel} response did not match the required brief schema. Please retry.`,
      502,
      "SCHEMA_MISMATCH",
      false
    );
  }
  return validated.data;
}

async function defaultGeminiGenerate(args: {
  requestText: string;
  apiKey: string;
  model: string;
  abortSignal: AbortSignal;
}): Promise<string | undefined> {
  const ai = new GoogleGenAI({ apiKey: args.apiKey });
  const response = await ai.models.generateContent({
    model: args.model,
    contents: buildUserPrompt(args.requestText),
    config: {
      systemInstruction: BRIEFREADY_SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      temperature: 0,
      abortSignal: args.abortSignal,
    },
  });
  return response.text;
}

export async function runWithAbortTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const timeoutError = () =>
    new AnalyzeProviderError(
      `${label} timed out after ${Math.max(1, Math.round(timeoutMs / 1000))}s.`,
      504,
      "TIMEOUT",
      true
    );

  try {
    const abortPromise = new Promise<never>((_, reject) => {
      onAbort = () => reject(timeoutError());
      controller.signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => controller.abort(), timeoutMs);
    });

    return await Promise.race([operation(controller.signal), abortPromise]);
  } catch (err) {
    if (controller.signal.aborted) {
      throw timeoutError();
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }
}

async function callGeminiOnce(
  requestText: string,
  apiKey: string,
  model: string,
  timeoutMs: number,
  geminiGenerate: NonNullable<ProviderDeps["geminiGenerate"]>
): Promise<RawAnalysis> {
  let responseText: string | undefined;
  try {
    responseText = await runWithAbortTimeout(
      (abortSignal) => geminiGenerate({ requestText, apiKey, model, abortSignal }),
      timeoutMs,
      "Gemini API"
    );
  } catch (err) {
    if (err instanceof AnalyzeProviderError) throw err;
    const status = parseStatus(err);
    const transient = isTransientError(err);
    if (status === 401 || status === 403) {
      throw new AnalyzeProviderError(
        "AI provider authentication failed. Check server-side GEMINI_API_KEY configuration.",
        503,
        "PROVIDER_AUTH_ERROR",
        false
      );
    }
    if (status === 404) {
      throw new AnalyzeProviderError(
        "Configured GEMINI_MODEL was not found. Set GEMINI_MODEL to an active model ID from Google AI Studio.",
        503,
        "MODEL_NOT_FOUND",
        false
      );
    }
    if (status === 429) {
      throw new AnalyzeProviderError(
        "AI rate limit reached. Please wait a moment and retry.",
        429,
        "RATE_LIMITED",
        true
      );
    }
    throw new AnalyzeProviderError(
      transient
        ? "Temporary AI provider issue. Please retry."
        : "Unable to analyse the request with the configured AI provider.",
      transient ? 503 : 502,
      transient ? "PROVIDER_TRANSIENT" : "PROVIDER_ERROR",
      transient
    );
  }

  return parseAndValidateModelJson(responseText, "Gemini");
}

async function callGroqOnce(
  requestText: string,
  apiKey: string,
  model: string,
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<RawAnalysis> {
  let res: Response;
  try {
    res = await runWithAbortTimeout(
      (signal) =>
        fetchFn("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0,
            messages: [
              { role: "system", content: BRIEFREADY_SYSTEM_PROMPT },
              { role: "user", content: buildUserPrompt(requestText) },
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "briefready_analysis",
                strict: true,
                schema: ANALYSIS_JSON_SCHEMA,
              },
            },
          }),
          signal,
        }),
      timeoutMs,
      "Backup provider"
    );
  } catch (err) {
    if (err instanceof AnalyzeProviderError) throw err;
    const timedOut = err instanceof Error && err.name === "AbortError";
    throw new AnalyzeProviderError(
      timedOut ? "Backup provider timed out. Please retry." : "Backup provider network failure.",
      timedOut ? 504 : 503,
      timedOut ? "TIMEOUT" : "PROVIDER_TRANSIENT",
      true
    );
  }

  if (!res.ok) {
    const retryable = res.status === 408 || res.status === 429 || res.status >= 500;
    throw new AnalyzeProviderError(
      res.status === 429
        ? "Backup AI rate limit reached. Please try again shortly."
        : "Backup AI provider returned an error.",
      res.status === 429 ? 429 : retryable ? 503 : 502,
      res.status === 429 ? "RATE_LIMITED" : "FALLBACK_ERROR",
      retryable
    );
  }

  let body: { choices?: Array<{ message?: { content?: string } }> };
  try {
    body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  } catch {
    throw new AnalyzeProviderError("Backup AI provider returned unreadable JSON.", 502, "INVALID_JSON", false);
  }

  const content = body.choices?.[0]?.message?.content;
  return parseAndValidateModelJson(content, "Groq");
}

/**
 * 7-step provider strategy:
 * - Call Gemini using process.env.GEMINI_MODEL (with AbortSignal cancellation)
 * - Retry ONCE only for transient failures (429/5xx/timeout)
 * - Cap per-attempt timeout at 12s when Groq fallback is enabled so total stays within route maxDuration
 * - Use Groq fallback ONLY if configured AND Gemini still fails transiently
 * - Never log raw client text or API secrets
 */
export async function analyzeWithProviders(
  requestText: string,
  deps: ProviderDeps = {}
): Promise<ProviderSuccess> {
  const env = deps.env ?? process.env;
  const geminiKey = env.GEMINI_API_KEY?.trim();
  const geminiModel = env.GEMINI_MODEL?.trim();
  const groqKey = env.GROQ_API_KEY?.trim();
  const groqModel = env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
  const baseTimeoutMs = getTimeoutMs(env.ANALYZE_TIMEOUT_MS);
  const geminiGenerate = deps.geminiGenerate ?? defaultGeminiGenerate;
  const fetchFn = deps.fetchFn ?? fetch;
  const sleepMs = deps.sleepMs ?? sleep;

  if (!geminiKey || !geminiModel) {
    if (groqKey) {
      const raw = await callGroqOnce(requestText, groqKey, groqModel, baseTimeoutMs, fetchFn);
      return { raw, provider: "groq", model: groqModel, fallbackUsed: true };
    }
    throw new AnalyzeProviderError(
      "Server is missing GEMINI_API_KEY or GEMINI_MODEL. Add them to .env.local (or Vercel Environment Variables) and restart.",
      503,
      "MISSING_CONFIG",
      false
    );
  }

  const attemptTimeoutMs = getAttemptTimeoutMs(baseTimeoutMs, Boolean(groqKey));

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await callGeminiOnce(requestText, geminiKey, geminiModel, attemptTimeoutMs, geminiGenerate);
      return { raw, provider: "gemini", model: geminiModel, fallbackUsed: false };
    } catch (err) {
      lastError = err;
      if (!isTransientError(err) || attempt === 1) {
        break;
      }
      await sleepMs(RETRY_DELAY_MS);
    }
  }

  if (groqKey && isTransientError(lastError)) {
    try {
      const raw = await callGroqOnce(requestText, groqKey, groqModel, attemptTimeoutMs, fetchFn);
      return { raw, provider: "groq", model: groqModel, fallbackUsed: true };
    } catch {
      // Throw transparent failure below when both providers fail.
      throw new AnalyzeProviderError(
        "Both primary (Gemini) and backup (Groq) AI providers are temporarily unavailable. Please retry in a moment.",
        503,
        "ALL_PROVIDERS_FAILED",
        true
      );
    }
  }

  if (lastError instanceof AnalyzeProviderError) {
    throw lastError;
  }
  throw new AnalyzeProviderError("Unable to complete analysis. Please try again.", 502, "UNKNOWN_ERROR", true);
}
