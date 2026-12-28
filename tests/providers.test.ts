import test from "node:test";
import assert from "node:assert/strict";
import {
  AnalyzeProviderError,
  analyzeWithProviders,
  runWithAbortTimeout,
  type ProviderEnv,
} from "../lib/providers.ts";
import type { RawAnalysis } from "../lib/schema.ts";

const VALID_RAW: RawAnalysis = {
  projectType: "website",
  requirements: [
    {
      text: "Portfolio website",
      category: "deliverable",
      classification: "confirmed",
      sourceQuote: "portfolio website",
      note: "Explicitly stated",
    },
  ],
  missingDecisions: [{ topic: "Exact deadline", reason: "No concrete date stated." }],
  brief: {
    projectTitle: "Portfolio Website",
    summary: "Portfolio website request",
    scopeAndDeliverables: "Portfolio website",
    features: "To be confirmed",
    styleOrDirection: "To be confirmed",
    constraints: "To be confirmed",
    deadline: "To be confirmed",
    responsibilities: "To be confirmed",
    acceptanceCriteria: "To be confirmed",
  },
  checklist: [
    { text: "Portfolio website", status: "confirmed", sourceQuote: "portfolio website" },
  ],
  clientQuestions: ["What is your target launch date?"],
};

const VALID_JSON = JSON.stringify(VALID_RAW);

const GEMINI_ONLY_ENV: ProviderEnv = {
  GEMINI_API_KEY: "test-gemini-placeholder",
  GEMINI_MODEL: "test-gemini-model",
};

const BOTH_ENV: ProviderEnv = {
  ...GEMINI_ONLY_ENV,
  GROQ_API_KEY: "test-groq-placeholder",
  GROQ_MODEL: "test-groq-model",
};

const noSleep = async () => {};

function makeGroqOkFetch(calls: { count: number }): typeof fetch {
  return (async () => {
    calls.count += 1;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: VALID_JSON } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;
}

function makeGroqErrorFetch(status: number, calls: { count: number }): typeof fetch {
  return (async () => {
    calls.count += 1;
    return new Response(JSON.stringify({ error: { message: "upstream error" } }), { status });
  }) as typeof fetch;
}

test("runWithAbortTimeout fires AbortSignal and throws 504 TIMEOUT", async () => {
  let aborted = false;
  await assert.rejects(
    () =>
      runWithAbortTimeout(
        (signal) =>
          new Promise<string>((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              aborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
        25,
        "Gemini API"
      ),
    (err: unknown) => {
      assert.ok(err instanceof AnalyzeProviderError);
      assert.equal(err.status, 504);
      assert.equal(err.code, "TIMEOUT");
      assert.equal(err.retryable, true);
      return true;
    }
  );
  assert.equal(aborted, true);
});

test("Missing Gemini config without Groq fails cleanly with 503 MISSING_CONFIG", async () => {
  await assert.rejects(
    () => analyzeWithProviders("Build a portfolio website.", { env: {}, sleepMs: noSleep }),
    (err: unknown) => {
      assert.ok(err instanceof AnalyzeProviderError);
      assert.equal(err.status, 503);
      assert.equal(err.code, "MISSING_CONFIG");
      assert.equal(err.retryable, false);
      return true;
    }
  );
});

test("Missing Gemini config with Groq configured uses Groq fallback directly", async () => {
  const groqCalls = { count: 0 };
  const result = await analyzeWithProviders("Build a portfolio website.", {
    env: { GROQ_API_KEY: "test-groq-placeholder", GROQ_MODEL: "test-groq-model" },
    fetchFn: makeGroqOkFetch(groqCalls),
    sleepMs: noSleep,
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.model, "test-groq-model");
  assert.equal(result.fallbackUsed, true);
  assert.equal(groqCalls.count, 1);
});

test("Gemini success on first attempt does not retry or call Groq", async () => {
  let geminiCalls = 0;
  const groqCalls = { count: 0 };
  const result = await analyzeWithProviders("Build a portfolio website.", {
    env: BOTH_ENV,
    geminiGenerate: async () => {
      geminiCalls += 1;
      return VALID_JSON;
    },
    fetchFn: makeGroqOkFetch(groqCalls),
    sleepMs: noSleep,
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.fallbackUsed, false);
  assert.equal(geminiCalls, 1);
  assert.equal(groqCalls.count, 0);
});

test("Gemini transient 503 retries once and recovers without calling Groq", async () => {
  let geminiCalls = 0;
  const groqCalls = { count: 0 };
  const result = await analyzeWithProviders("Build a portfolio website.", {
    env: BOTH_ENV,
    geminiGenerate: async () => {
      geminiCalls += 1;
      if (geminiCalls === 1) {
        const err = new Error("503 UNAVAILABLE");
        (err as { status?: number }).status = 503;
        throw err;
      }
      return VALID_JSON;
    },
    fetchFn: makeGroqOkFetch(groqCalls),
    sleepMs: noSleep,
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.fallbackUsed, false);
  assert.equal(geminiCalls, 2);
  assert.equal(groqCalls.count, 0);
});

test("Gemini repeated 503 falls back to Groq when configured", async () => {
  let geminiCalls = 0;
  const groqCalls = { count: 0 };
  const result = await analyzeWithProviders("Build a portfolio website.", {
    env: BOTH_ENV,
    geminiGenerate: async () => {
      geminiCalls += 1;
      const err = new Error("503 UNAVAILABLE");
      (err as { status?: number }).status = 503;
      throw err;
    },
    fetchFn: makeGroqOkFetch(groqCalls),
    sleepMs: noSleep,
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.fallbackUsed, true);
  assert.equal(geminiCalls, 2);
  assert.equal(groqCalls.count, 1);
});

test("Gemini and Groq both failing transiently returns 503 ALL_PROVIDERS_FAILED", async () => {
  const groqCalls = { count: 0 };
  await assert.rejects(
    () =>
      analyzeWithProviders("Build a portfolio website.", {
        env: BOTH_ENV,
        geminiGenerate: async () => {
          const err = new Error("503 UNAVAILABLE");
          (err as { status?: number }).status = 503;
          throw err;
        },
        fetchFn: makeGroqErrorFetch(500, groqCalls),
        sleepMs: noSleep,
      }),
    (err: unknown) => {
      assert.ok(err instanceof AnalyzeProviderError);
      assert.equal(err.status, 503);
      assert.equal(err.code, "ALL_PROVIDERS_FAILED");
      assert.equal(err.retryable, true);
      return true;
    }
  );
  assert.equal(groqCalls.count, 1);
});

test("Non-retryable Gemini errors (401, 404) do not retry or fall back to Groq", async () => {
  for (const status of [401, 404]) {
    let geminiCalls = 0;
    const groqCalls = { count: 0 };
    const expectedCode = status === 401 ? "PROVIDER_AUTH_ERROR" : "MODEL_NOT_FOUND";
    await assert.rejects(
      () =>
        analyzeWithProviders("Build a portfolio website.", {
          env: BOTH_ENV,
          geminiGenerate: async () => {
            geminiCalls += 1;
            const err = new Error(`HTTP ${status}`);
            (err as { status?: number }).status = status;
            throw err;
          },
          fetchFn: makeGroqOkFetch(groqCalls),
          sleepMs: noSleep,
        }),
      (err: unknown) => {
        assert.ok(err instanceof AnalyzeProviderError);
        assert.equal(err.status, 503);
        assert.equal(err.code, expectedCode);
        assert.equal(err.retryable, false);
        return true;
      }
    );
    assert.equal(geminiCalls, 1);
    assert.equal(groqCalls.count, 0);
  }
});

test("Gemini 429 retries once and surfaces 429 RATE_LIMITED without Groq", async () => {
  let geminiCalls = 0;
  await assert.rejects(
    () =>
      analyzeWithProviders("Build a portfolio website.", {
        env: GEMINI_ONLY_ENV,
        geminiGenerate: async () => {
          geminiCalls += 1;
          const err = new Error("429 Resource exhausted");
          (err as { status?: number }).status = 429;
          throw err;
        },
        sleepMs: noSleep,
      }),
    (err: unknown) => {
      assert.ok(err instanceof AnalyzeProviderError);
      assert.equal(err.status, 429);
      assert.equal(err.code, "RATE_LIMITED");
      assert.equal(err.retryable, true);
      return true;
    }
  );
  assert.equal(geminiCalls, 2);
});

test("Malformed JSON and schema mismatches fail with 502 without retrying or fabricating output", async () => {
  for (const [payload, expectedCode] of [
    ["not-valid-json{", "INVALID_JSON"],
    [JSON.stringify({ projectType: "website" }), "SCHEMA_MISMATCH"],
  ] as const) {
    let geminiCalls = 0;
    const groqCalls = { count: 0 };
    await assert.rejects(
      () =>
        analyzeWithProviders("Build a portfolio website.", {
          env: BOTH_ENV,
          geminiGenerate: async () => {
            geminiCalls += 1;
            return payload;
          },
          fetchFn: makeGroqOkFetch(groqCalls),
          sleepMs: noSleep,
        }),
      (err: unknown) => {
        assert.ok(err instanceof AnalyzeProviderError);
        assert.equal(err.status, 502);
        assert.equal(err.code, expectedCode);
        assert.equal(err.retryable, false);
        return true;
      }
    );
    assert.equal(geminiCalls, 1);
    assert.equal(groqCalls.count, 0);
  }
});

test("Empty Gemini output retries once and falls back to Groq when configured", async () => {
  let geminiCalls = 0;
  const groqCalls = { count: 0 };
  const result = await analyzeWithProviders("Build a portfolio website.", {
    env: BOTH_ENV,
    geminiGenerate: async () => {
      geminiCalls += 1;
      return "   ";
    },
    fetchFn: makeGroqOkFetch(groqCalls),
    sleepMs: noSleep,
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.fallbackUsed, true);
  assert.equal(geminiCalls, 2);
  assert.equal(groqCalls.count, 1);
});
