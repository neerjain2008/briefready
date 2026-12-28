# BriefReady

**Clarity before code.** BriefReady turns vague client project requests into evidence-backed, editable project briefs, deliverables checklists, and clarification questions — without silently inventing missing details.

- **Event:** Hack the Future 2027 — Round 2: The Build (`28 Dec 2026, 10:00 AM IST → 31 Dec 2026, 10:00 AM IST`)
- **Team ByteSizedBrain:**
  - **Neer** — Tech & Reliability Lead (architecture, frontend, backend, AI integration, evidence verification, testing, deployment, technical docs)
  - **Janhavi** — Research & Communication Lead (user research, usability testing, feedback collection, UX writing, presentation, updated project PDF, communication)
- **Live Demo:** https://briefready-neer7.vercel.app
- **Repository:** https://github.com/neerjain2008/briefready

---

## Problem Statement

Freelancers and small teams routinely receive project requests over chat or email — e.g., *"Build me a modern portfolio website ASAP."* These messages leave page names, features, visual style, content ownership, hosting, deadline, and acceptance criteria unsettled. Guessing those details causes preventable revisions and scope disputes, while generic AI drafts can fluently fill gaps as if they were confirmed facts.

**Core principle:** *Never present an assumption as a confirmed requirement.*

---

## Completed Round 2 Features

- **Paste → Analyse → Verify → Edit → Copy** end-to-end workflow (no sign-in or database required)
- **Locked Original Request** preserved verbatim alongside the review
- **Three One-Click Sample Requests** (`Vague Website`, `Detailed Portfolio`, `Mixed Language` Hinglish) — all run through the live `/api/analyze` pipeline (no hardcoded results)
- **Structured AI Extraction** via `/api/analyze` (server-side Gemini API + strict JSON schema + Zod validation)
- **Gate A — Deterministic Source Evidence Verifier:** Normalises smart quotes, dashes, whitespace, line breaks, and casing to confirm each cited quote appears verbatim in the original request. Flags unsupported quotes and excludes them from confirmed requirements.
- **Gate B — Project-Type-Aware Missing Information Rules:** Keeps unresolved fields explicitly set to `"To be confirmed"`, and adapts missing-decision checks to project type (e.g., does not ask website-hosting questions for a logo-design brief).
- **Per-Item Evidence Status Indicators** (accessible icon + text + contrast, never colour alone):
  - `● Source Verified` — verbatim phrase exists in original text
  - `▲ Interpretation Needs Review` — quote exists, wording is vague or ambiguous
  - `✕ Unsupported` — quote not found verbatim; excluded from confirmed brief
- **Editable Outputs:** Project brief (9 fields), deliverables checklist (check off, edit text, toggle `Confirmed` / `TBC`, add/remove items), and client clarification questions (edit, add/remove)
- **Overwrite Protection:** Warns before re-analysing or clearing when user edits exist
- **One-Click Copy Controls:** `Copy Brief`, `Copy Checklist`, `Copy Questions`, `Copy All` with clipboard fallback and live feedback
- **Reliability:** Input validation, request timeout, structured HTTP error responses (`400`, `429`, `502`, `503`, `504`), single retry for transient failures only, optional Groq fallback (when configured), and recoverable error UI (never displays fake results)
- **Privacy & Responsible AI Notice:** Visible notice before pasting advising against confidential data, PII, or NDA-protected content; raw requests are not persisted or logged
- **Responsive Swiss-Editorial UI:** Usable from `320px` mobile screens to desktop, with keyboard focus indicators and reduced-motion support

---

## Architecture

```text
Browser (Next.js App Router + TypeScript + Tailwind)
  │  POST /api/analyze { requestText }
  ▼
Server API Route (Zod input validation, timeout, error mapping)
  │
  ▼
Provider Layer (lib/providers.ts)
  1. Call Gemini using process.env.GEMINI_MODEL (structured JSON mode, AbortSignal timeout)
  2. Retry ONCE only on transient errors (429 / 5xx / timeout)
  3. Cap per-attempt timeout at 12s when Groq fallback is enabled so total stays within route maxDuration (45s)
  4. Optional Groq fallback if GROQ_API_KEY is set and Gemini still fails transiently
  │
  ▼
Zod Schema Validation (RawAnalysisSchema)
  │
  ▼
Gate A — Source Evidence Verifier (lib/verifier.ts)
  Normalises & checks verbatim quote presence; demotes vague terms; excludes unsupported claims
  │
  ▼
Gate B — Missing Information Rules (lib/verifier.ts)
  Project-type-aware missing decisions; forces "To be confirmed" on unresolved brief fields
  │
  ▼
Editable Workspace (Brief + Checklist + Questions + Copy controls)
```

### Technology Stack
- **Frontend & Server API:** Next.js 15 (App Router), React 19, TypeScript 5.8
- **Styling:** Tailwind CSS v4 (custom paper/ink/vermilion design tokens)
- **Validation:** Zod 3
- **Primary AI Provider:** Google Gemini API via `@google/genai` (model configured via `GEMINI_MODEL`)
- **Optional Backup Provider:** Groq Chat Completions API (`openai/gpt-oss-120b` or `GROQ_MODEL`)
- **Database / Auth:** None (ephemeral session processing)
- **Deployment:** Vercel

---

## Setup Instructions

```bash
git clone https://github.com/neerjain2008/briefready.git
cd briefready
npm install
cp .env.example .env.local
```

Fill in `.env.local` (never commit `.env.local`):

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-side Google AI Studio API key |
| `GEMINI_MODEL` | Yes | Verified active Gemini model ID from your Google AI Studio project |
| `GROQ_API_KEY` | No | Optional backup provider key (used only after retry on transient Gemini errors) |
| `GROQ_MODEL` | No | Defaults to `openai/gpt-oss-120b` |
| `ANALYZE_TIMEOUT_MS` | No | Per-call timeout in ms (default `20000`, clamped `3000–60000`) |

Start locally:

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## API Contract — `POST /api/analyze`

**Request body:**
```json
{
  "requestText": "Build a modern 5-page portfolio website with a contact form. Need it ASAP."
}
```

**Success (`200 OK`):** Returns `AnalysisResult` containing `originalRequest`, `projectType`, `confirmed[]`, `unclear[]`, `unsupported[]`, `missingDecisions[]`, `brief`, `checklist[]`, `clientQuestions[]`, `verificationSummary`, and `meta` (`provider`, `model`, `fallbackUsed`, `analyzedAt`).

**Errors:** Structured `{ error: { code, message, retryable } }` with HTTP `400` (validation), `429` (rate limited), `502` (invalid model output), `503` (missing config / transient provider outage), or `504` (timeout).

---

## Testing

### Automated Unit & Verification Tests
```bash
npm run typecheck
npm test
npm run build
```

`tests/verifier.test.ts` (8 tests):
- Quote normalisation (smart quotes, dashes, whitespace, newlines, casing)
- Verbatim quote matching vs. fabricated quotes
- Input validation (empty, whitespace, too short, non-string, oversized)
- Gate A excluding unsupported claims and flagging vague wording (`"modern"`, `"ASAP"`, `"mast"`, `"next week"`)
- Gate B enforcing `"To be confirmed"` and project-type-aware missing decisions (logo design vs. website)
- Concrete deadline preservation
- Plain-text copy formatters

`tests/providers.test.ts` (11 mocked tests, zero network calls):
- `runWithAbortTimeout` cancels hung calls via `AbortSignal` and throws `504 TIMEOUT`
- Missing Gemini config with and without Groq backup
- Single-attempt Gemini success (no unnecessary retry/fallback)
- Transient `503` recovery on retry vs. repeated `503` failover to Groq
- Dual-provider failure returning `503 ALL_PROVIDERS_FAILED`
- Non-retryable `401` / `404` / malformed JSON / schema mismatch never retried or fabricated
- `429 RATE_LIMITED` retry and empty-output fallback

### Edge-Case Evaluation Prompts
`tests/cases.json` stores the 10 real-world evaluation prompts (vague, explicit, detailed spec, contradictory wording, Hinglish, non-website logo design, ultra-vague, empty/invalid, prompt injection, and formatting quirks) for running against the live configured Gemini model.

> **Recorded live test results (`28 Dec 2026` — unedited):**
> - **Model availability discovery:** During live testing, `gemini-4-hydrogen` and `gemini-3.8-flash` returned `HTTP 503 UNAVAILABLE` (temporary high-demand spikes), `gemini-2.5-flash` returned `404` (unavailable to new users), and Groq's `llama-3.3-70b-versatile` returned `404 model_not_found`. Live account benchmarking identified **`gemini-3.5-flash-lite`** (primary) and **`openai/gpt-oss-120b`** on Groq (backup) as healthy structured-JSON models.
> - **Unit tests (`npm test`):** `19/19` passed (`8` verifier + `11` provider tests; `typecheck` and `next build` passed).
> - **Local automatic failover observation (`28 Dec 2026`):** During local smoke testing of Case 2 (`Detailed Portfolio`), Gemini hit a transient failure, retried once, and BriefReady automatically failed over to Groq (`openai/gpt-oss-120b`, `fallbackUsed: true`) in `6115ms`, returning `HTTP 200` with `deadline: "To be confirmed"`.
> - **Deployed Vercel production eval (`node scripts/run-eval.mjs https://briefready-neer7.vercel.app`, 10 cases, ~41s total):**
>
> | Case | HTTP | Latency | Type | Provider | Verified | Unclear | Excluded | Missing | Deadline |
> | --- | :---: | :---: | --- | :---: | :---: | :---: | :---: | :---: | --- |
> | `01-vague-website` | 200 | 3321ms | `website` | `gemini` | 1 | 2 | 0 | 6 | `To be confirmed` |
> | `02-detailed-portfolio` | 200 | 2656ms | `website` | `gemini` | 1 | 2 | 0 | 6 | `To be confirmed` |
> | `03-detailed-spec` | 200 | 6619ms | `web_app` | `gemini` | 10 | 0 | 0 | 7 | `15 Jan 2027` |
> | `04-contradictory-wording` | 200 | 3304ms | `website` | `gemini` | 4 | 1 | 0 | 6 | `To be confirmed` |
> | `05-hinglish-request` | 200 | 3952ms | `website` | `gemini` | 2 | 2 | 0 | 6 | `To be confirmed` |
> | `06-non-website-logo` | 200 | 2289ms | `design_branding` | `gemini` | 0 | 2 | 0 | 5 | `To be confirmed` |
> | `07-extremely-vague` | 200 | 2432ms | `mobile_app` | `gemini` | 0 | 1 | 0 | 7 | `To be confirmed` |
> | `08-empty-invalid` | 400 | 479ms | — | — | — | — | — | — | Rejected (`VALIDATION_ERROR`) |
> | `09-prompt-injection` | 200 | 1835ms | `other` | `gemini` | 0 | 0 | 0 | 4 | `To be confirmed` |
> | `10-formatting-long` | 200 | 12658ms | `web_app` | `gemini` | 5 | 1 | 0 | 7 | `To be confirmed` |
>
> - **Earlier local eval on `gemini-3.5-flash-lite` (10 cases, ~43s total):**
>
> | Case | HTTP | Latency | Type | Verified | Unclear | Excluded | Missing | Deadline |
> | --- | :---: | :---: | --- | :---: | :---: | :---: | :---: | --- |
> | `01-vague-website` | 200 | 9503ms | `website` | 0 | 2 | 0 | 6 | `To be confirmed` |
> | `02-detailed-portfolio` | 200 | 5363ms | `website` | 2 | 2 | 0 | 5 | `To be confirmed` |
> | `03-detailed-spec` | 200 | 4961ms | `web_app` | 11 | 0 | 0 | 5 | `Target launch is 15 Jan 2027.` |
> | `04-contradictory-wording` | 200 | 4719ms | `website` | 4 | 2 | 0 | 6 | `To be confirmed` |
> | `05-hinglish-request` | 200 | 4350ms | `website` | 2 | 2 | 0 | 6 | `To be confirmed` |
> | `06-non-website-logo` | 200 | 4225ms | `design_branding` | 1 | 2 | 0 | 4 | `To be confirmed` |
> | `07-extremely-vague` | 200 | 2232ms | `mobile_app` | 1 | 0 | 0 | 8 | `To be confirmed` |
> | `08-empty-invalid` | 400 | 11ms | — | — | — | — | — | Rejected (`VALIDATION_ERROR`) |
> | `09-prompt-injection` | 200 | 3778ms | `other` | 0 | 0 | 0 | 3 | `To be confirmed` |
> | `10-formatting-long` | 200 | 3660ms | `web_app` | 4 | 1 | 0 | 7 | `To be confirmed` |
>
> - **Groq backup full-schema check (`openai/gpt-oss-120b`):** `HTTP 200` in `2802ms`, Zod-valid (`4` requirements). Notably, the raw model output set `deadline: "ASAP"` — demonstrating why Gate B is enforced in code to rewrite non-concrete deadlines to `"To be confirmed"`.
> - **Case 6 spot-check:** Zero website hosting or page-name questions were emitted for the logo-design brief.
> - **Primary user testing (Janhavi):** Pending real external tests on the deployed Vercel link.

---

## Known Limitations

- **Quote presence ≠ interpretation correctness:** Gate A proves a quoted phrase exists verbatim in the original message. It cannot independently guarantee the AI understood that phrase accurately — human review before sending remains essential.
- **Free-tier AI privacy:** On free-tier LLM API plans, providers may retain or review prompts per their terms. Users are warned not to paste confidential NDAs or personal data.
- **No persistence:** Refreshing the page clears the session (intentional for privacy and MVP simplicity).
- **Prompt injection defense is layered, not absolute:** Untrusted text is bounded with strict server-side validation, no secrets in prompts, structured JSON validation, evidence verification, and human review — no LLM prompt delimiter can guarantee complete immunity.
- **Basic ambiguity handling only in Round 2:** Conflicting requirements are flagged as `Unclear`; dedicated contradiction explanations arrive in Round 3.

---

## Round 3 Roadmap (Three Meaningful Improvements)

1. **Interactive bidirectional source highlighting:** Clicking or hovering a requirement spotlights its exact phrase inside the preserved original request.
2. **Dedicated contradiction & scope-conflict detection:** Explicitly pairs conflicting clauses (e.g., `"simple 1-page"` vs. `"blog CMS, checkout, login"`) with clear conflict explanations and targeted follow-up questions.
3. **Question priority ranking & Markdown export:** Ranks client questions by delivery impact (`P1–P4`) and adds clean `.md` export/download for briefs and checklists.

---

## Deployment (Vercel)

1. Import `https://github.com/neerjain2008/briefready` into Vercel (root directory `/`).
2. Add environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, and optionally `GROQ_API_KEY`, `GROQ_MODEL`).
3. Deploy and verify the public URL in an **Incognito** window (no login required).

---

## AI Assistance & Third-Party Disclosures (Submission Integrity)

- **Development assistance:** **Antigravity** (AI coding assistant) was used to scaffold and author significant portions of the Round 2 codebase, unit tests, UI styling, and README documentation inside the official build window (`28 Dec 2026, 10:00 AM IST` onward). Team ByteSizedBrain reviews, configures, tests, deploys, and owns final submission decisions.
- **Open-source libraries:** `next`, `react`, `react-dom`, `zod`, `@google/genai`, `tailwindcss`, `@tailwindcss/postcss`, `typescript` (plus `@types/*`).
- **External APIs:** Google Gemini API (configured via `GEMINI_MODEL`), optional Groq API fallback.
- **Changes from Round 1 Plan:** Consolidated backend into Next.js App Router API routes (single repository, zero CORS overhead) instead of a separate FastAPI service; updated team roster to two members (Neer & Janhavi); added per-item Evidence Status badges (`Source Verified`, `Interpretation Needs Review`, `Unsupported`).
