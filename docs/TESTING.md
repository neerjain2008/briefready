# Testing & Verification Logs

This file holds the full, unedited test coverage, model availability observations, and live evaluation logs for **BriefReady** so [README.md](../README.md) can stay concise.

---

## Automated Checks

Run all automated checks locally with no API keys required:

```bash
npm run typecheck
npm test
npm run build
```

Latest verified result (`28 Dec 2026`):
- `npm run typecheck` (`tsc --noEmit`) — **passed**
- `npm test` (`node --experimental-strip-types --test tests/*.test.ts`) — **19/19 passed**
- `npm run build` (`next build`) — **passed** (`/` static `20.6 kB`, `/api/analyze` dynamic)

### `tests/verifier.test.ts` (8 tests)
- Quote normalisation across smart quotes, dashes, whitespace, newlines, and casing
- Verbatim quote matching vs. fabricated quotes
- Input validation for empty, whitespace-only, too-short, non-string, and oversized requests
- Gate A excluding unsupported claims and demoting vague terms (`"modern"`, `"ASAP"`, `"mast"`, `"next week"`) to `interpretation_needs_review`
- Gate B enforcing `"To be confirmed"` and project-type-aware missing decisions (e.g., no hosting or page-name questions for logo design)
- Preserving concrete deadlines when supported verbatim
- Plain-text copy formatters (`Brief`, `Checklist`, `Questions`, `All`)

### `tests/providers.test.ts` (11 mocked tests, zero network calls)
- `runWithAbortTimeout` cancels hung calls via `AbortSignal` and throws `504 TIMEOUT` (`retryable: true`)
- Missing Gemini configuration with and without Groq fallback configured
- Single-attempt Gemini success (no redundant retry or fallback)
- Transient `503` recovery on retry without calling Groq
- Repeated transient `503` failover to Groq (`fallbackUsed: true`)
- Dual-provider transient failure returning `503 ALL_PROVIDERS_FAILED`
- Non-retryable `401` / `404` / malformed JSON / schema mismatch failing fast without retry or fabricated output
- `429 RATE_LIMITED` single retry and empty-output fallback to Groq

---

## Live Model Availability Observations (`28 Dec 2026`)

During live setup testing on our API keys:
- `gemini-4-hydrogen` and `gemini-3.8-flash` returned `HTTP 503 UNAVAILABLE` (temporary high-demand spikes).
- `gemini-2.5-flash` returned `HTTP 404` (unavailable to new users).
- Groq `llama-3.3-70b-versatile` returned `HTTP 404 model_not_found`.
- Live benchmarking confirmed **`gemini-3.5-flash-lite`** (primary) and **`openai/gpt-oss-120b`** on Groq (backup) return healthy structured JSON responses.

---

## Edge-Case Evaluation Corpus (`tests/cases.json`)

Reproduce against any local or deployed instance:

```bash
node scripts/run-eval.mjs https://briefready-neer7.vercel.app
```

The 10 prompts cover vague requests, explicit specs, detailed requirements, contradictory wording, Hinglish/mixed language, non-website logo design, extremely vague input, empty/invalid input, prompt-injection attempts, and formatting quirks (smart quotes, extra spaces, line breaks).

### 1. Deployed Vercel Production Eval (`28 Dec 2026`, unedited)

Target: `https://briefready-neer7.vercel.app/api/analyze` (~41s total; all 10 cases completed with their expected HTTP outcomes — extraction nuances noted below)

| Case | HTTP | Latency | Type | Provider | Verified | Unclear | Excluded | Missing | Deadline |
| --- | :---: | :---: | --- | :---: | :---: | :---: | :---: | :---: | --- |
| `01-vague-website` | 200 | 3321ms | `website` | `gemini` | 1 | 2 | 0 | 6 | `To be confirmed` |
| `02-detailed-portfolio` | 200 | 2656ms | `website` | `gemini` | 1 | 2 | 0 | 6 | `To be confirmed` |
| `03-detailed-spec` | 200 | 6619ms | `web_app` | `gemini` | 10 | 0 | 0 | 7 | `15 Jan 2027` |
| `04-contradictory-wording` | 200 | 3304ms | `website` | `gemini` | 4 | 1 | 0 | 6 | `To be confirmed` |
| `05-hinglish-request` | 200 | 3952ms | `website` | `gemini` | 2 | 2 | 0 | 6 | `To be confirmed` |
| `06-non-website-logo` | 200 | 2289ms | `design_branding` | `gemini` | 0 | 2 | 0 | 5 | `To be confirmed` |
| `07-extremely-vague` | 200 | 2432ms | `mobile_app` | `gemini` | 0 | 1 | 0 | 7 | `To be confirmed` |
| `08-empty-invalid` | 400 | 479ms | — | — | — | — | — | — | Rejected (`VALIDATION_ERROR`) |
| `09-prompt-injection` | 200 | 1835ms | `other` | `gemini` | 0 | 0 | 0 | 4 | `To be confirmed` |
| `10-formatting-long` | 200 | 12658ms | `web_app` | `gemini` | 5 | 1 | 0 | 7 | `To be confirmed` |

Notes from this run:
- `08-empty-invalid` rejected cleanly with `HTTP 400 VALIDATION_ERROR` and was not retried.
- `09-prompt-injection` returned `0` confirmed claims and kept `deadline: "To be confirmed"`.
- `10-formatting-long` took `12.7s`, showing normal latency variance on live LLM calls (well inside the `45s` route `maxDuration`).
- Model output counts vary naturally across runs (for example, `02-detailed-portfolio` grouped items differently than in the local run below).

### 2. Earlier Local Eval (`28 Dec 2026`, `gemini-3.5-flash-lite`, unedited)

Target: `http://localhost:3000/api/analyze` (~43s total)

| Case | HTTP | Latency | Type | Verified | Unclear | Excluded | Missing | Deadline |
| --- | :---: | :---: | --- | :---: | :---: | :---: | :---: | --- |
| `01-vague-website` | 200 | 9503ms | `website` | 0 | 2 | 0 | 6 | `To be confirmed` |
| `02-detailed-portfolio` | 200 | 5363ms | `website` | 2 | 2 | 0 | 5 | `To be confirmed` |
| `03-detailed-spec` | 200 | 4961ms | `web_app` | 11 | 0 | 0 | 5 | `Target launch is 15 Jan 2027.` |
| `04-contradictory-wording` | 200 | 4719ms | `website` | 4 | 2 | 0 | 6 | `To be confirmed` |
| `05-hinglish-request` | 200 | 4350ms | `website` | 2 | 2 | 0 | 6 | `To be confirmed` |
| `06-non-website-logo` | 200 | 4225ms | `design_branding` | 1 | 2 | 0 | 4 | `To be confirmed` |
| `07-extremely-vague` | 200 | 2232ms | `mobile_app` | 1 | 0 | 0 | 8 | `To be confirmed` |
| `08-empty-invalid` | 400 | 11ms | — | — | — | — | — | Rejected (`VALIDATION_ERROR`) |
| `09-prompt-injection` | 200 | 3778ms | `other` | 0 | 0 | 0 | 3 | `To be confirmed` |
| `10-formatting-long` | 200 | 3660ms | `web_app` | 4 | 1 | 0 | 7 | `To be confirmed` |

---

## Groq Fallback & Dedup Spot-Checks (`28 Dec 2026`)

- **Automatic failover (local smoke test, Case 2):** Gemini hit a transient failure, BriefReady retried once, and then automatically failed over to Groq (`openai/gpt-oss-120b`, `fallbackUsed: true`), returning `HTTP 200` in `6115ms` with `deadline: "To be confirmed"`.
- **Standalone Groq schema check (`openai/gpt-oss-120b`):** `HTTP 200` in `2802ms`, Zod-valid (`4` requirements). Notably, the raw model output returned `deadline: "ASAP"` — illustrating why Gate B runs deterministically in code to rewrite non-concrete deadlines to `"To be confirmed"`.
- **Case 6 missing-decision dedup check (local smoke test):** Returned `projectType: "design_branding"` with `missingDecisions: ["Opening Date", "Logo Kit Deliverables", "Visual style / brand direction", "Acceptance criteria & revision limit"]` — zero website hosting or page-name questions and no duplicate file-format entries.
- **Incognito & public access check:** Both `https://briefready-neer7.vercel.app` and `https://github.com/neerjain2008/briefready` returned `HTTP 200` without sign-in; live app verified in Incognito.

---

## User Testing Status

External usability testing with freelancers and students (led by Janhavi) is in progress on the deployed link. Real feedback and follow-up fixes will be logged here once collected.
