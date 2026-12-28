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

## User Testing Results (`28 Dec 2026`, unedited summary)

Five real responses were collected by Janhavi via Google Forms against the live deployment (`https://briefready-neer7.vercel.app`) on `28 Dec 2026` (`16:37–20:12 IST`). Responses are anonymised below (`T1–T5`).

| ID | Time (IST) | Role | Device | Request Tested | Clarity (1–5) | Invented Detail? | Would Send Qs? | Edit & Copy Smooth? | Tester Comment (verbatim) |
| --- | :---: | --- | --- | --- | :---: | :---: | :---: | :---: | --- |
| T1 | 16:37 | Student builder | Laptop / Desktop | Sample 1: Vague Website | 5 | No | Yes, as-is | Yes | *"Nothing was confusing. The side-by-side view is really clear— ust slightly tighter padding on mobile screens would make it nicer to scroll through"* |
| T2 | 16:50 | Other | Phone | Sample 1: Vague Website | 4 | No | Yes, as-is | Mostly — minor issue | *"Improving the layout and making the instructions clearer would make the experience smoother and more user-friendly."* |
| T3 | 16:56 | Student builder | Laptop / Desktop | Own non-confidential request | 5 | No | Yes, as-is | Yes | *"The website was well-organised and informative, but I wish there were even more content to explore."* |
| T4 | 17:14 | Student builder | Phone | Sample 1: Vague Website | 4 | No | Yes, as-is | Mostly — minor issue | *"No,It wasn’t Confusing. But a little bit Customisation would make it better."* |
| T5 | 20:12 | Student builder | Laptop / Desktop | Own non-confidential request | 5 | No | Yes, as-is | Yes | *"Functioning is good, i dont find anything broke"* |

### Summary (`n = 5`)
- **Clarity of Confirmed vs. Unclear vs. Missing:** mean **`4.6 / 5`** (`5/5` on desktop `n=3`, `4/5` on phone `n=2`).
- **Perceived assumptions / invented details:** **`5/5` answered No** *(small sample; not a guarantee against misinterpretation)*.
- **Would send copied client questions:** **`5/5` answered Yes, as-is**.
- **Editing & copying smoothness:** **`3/3` desktop testers answered Yes**; **`2/2` phone testers answered "Mostly — minor issue"**.

### Changes Made Directly From This Feedback
1. **Tighter mobile spacing & layout** (`T1`, `T2`): reduced mobile outer padding, card padding, masthead spacing, and default textarea height so phones scroll cleanly without wasted space.
2. **Clearer step-by-step guidance & jump links** (`T2`): added a compact 3-step guide directly above the input box and an inline `Jump:` anchor bar (`Confirmed · Unclear · Missing · Brief · Checklist · Questions`) below the copy buttons.
3. **Improved mobile editing UX** (`T2`, `T4` — phone *"Mostly — minor issue"*): changed single-line checklist and question editors to multi-line `<textarea>` fields, bumped mobile input text to `16px` (`sm:text-[14px]`) to prevent iOS Safari zoom-on-focus, and slightly enlarged mobile tap targets on `TBC` / `✕` buttons.
4. **Brief customisation filter** (`T4`): added an `All (9)` / `Unconfirmed Only` toggle on the Editable Project Brief so users can focus straight on unresolved fields.

### Post-Fix Mobile Verification (`28 Dec 2026, 20:52 IST`)
- **Device / Browser:** Android Chrome (live URL `https://briefready-neer7.vercel.app`)
- **Request tested:** Sample 3 — Mixed Language (Hinglish): `"Ek mast landing page chahiye next week tak, contact button daal dena."`
- **Observed result:** Clean header, 3-step guide, `2` Verified (`"landing page"`, `"contact button daal dena"`), `2` Needs Review, `0` Excluded, `6` Missing, copy bar, and `Jump:` links — no horizontal overflow or layout glitches reported (`"everything is fine now"`).

### Known Sample Limitations
- `4/5` Google Form respondents were student builders and `1/5` selected *Other* — no full-time freelance designers or agencies have submitted via the form yet.
- `3/5` tested Sample 1 and `2/5` tested their own requests via the form; Sample 3 (Hinglish) was verified separately in automated evals and the post-fix Android Chrome check above.
