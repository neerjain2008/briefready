# BriefReady

**Clarity before code.**

BriefReady turns vague client messages into evidence-backed, editable project briefs, deliverables checklists, and clarification questions — without silently inventing missing details.

[Live Demo](https://briefready-neer7.vercel.app) · [Testing Logs](https://github.com/neerjain2008/briefready/blob/main/docs/TESTING.md) · [Source Code](https://github.com/neerjain2008/briefready)

Built by **Team ByteSizedBrain** for **Hack the Future 2027** (Round 2: The Build).

---

## The Problem

Freelancers and small teams often receive project requests over chat or email:

> *"Build me a modern portfolio website ASAP."*

Messages like this leave out page names, concrete scope, visual direction, content ownership, hosting, deadlines, and acceptance criteria. Guessing fills those gaps with silent assumptions, leading to revisions and scope disputes later. Generic AI chat drafts have the same risk: they can sound confident while inventing details the client never agreed to.

## The Solution

BriefReady enforces one rule: **never present an assumption as a confirmed requirement.**

It runs pasted client messages through a five-step workflow — **Paste → Analyse → Verify → Edit → Copy** — pairing structured AI extraction with deterministic verification gates in code:

- **Gate A (Source Evidence):** Checks that every cited phrase exists verbatim in the original request (normalising quotes, dashes, whitespace, line breaks, and casing). Unsupported claims are flagged and kept out of the confirmed brief.
- **Gate B (Missing Information):** Applies project-type-aware checks (for example, not asking about website hosting on a logo-design brief) and keeps unresolved fields marked `To be confirmed`.

Every extracted item carries an explicit status badge using icon + text:

- `● Source Verified` — quoted phrase appears verbatim in the original message
- `▲ Interpretation Needs Review` — quoted phrase exists, wording is vague or ambiguous
- `✕ Unsupported` — quote could not be verified; excluded from the confirmed brief

---

## Features

- **Side-by-side review workspace** that keeps the original client message locked verbatim beside the analysis
- **Three built-in sample requests** (`Vague Website`, `Detailed Portfolio`, `Mixed Language` Hinglish) running through the live `/api/analyze` pipeline
- **Editable outputs** for the 9-field project brief, deliverables checklist (check off, edit, toggle `Confirmed` / `TBC`, add/remove), and client clarification questions
- **Overwrite protection** before clearing or re-analysing when unsaved edits exist
- **One-click copy controls** for `Brief`, `Checklist`, `Questions`, or `All`, with clipboard fallback
- **Graceful failure handling** with input validation, timeouts, single retry on transient errors, optional Groq backup, and explicit errors (never fabricated fallback briefs)
- **Privacy notice** advising users not to paste confidential data, PII, or NDA material; raw requests are not stored or logged
- **Responsive, keyboard-accessible UI** from `320px` mobile screens to desktop, with reduced-motion support

---

## How It Works

```text
Browser (Next.js App Router)
  │  POST /api/analyze { requestText }
  ▼
Validation & API Route (Zod input checks, HTTP error mapping)
  │
  ▼
Provider Layer (lib/providers.ts)
  • Primary: Google Gemini via GEMINI_MODEL (structured JSON, AbortSignal timeout)
  • Retry once on transient errors (429 / 5xx / timeout)
  • Optional fallback: Groq via GROQ_MODEL (12s per-attempt cap when enabled)
  │
  ▼
Schema Check (RawAnalysisSchema via Zod)
  │
  ▼
Gate A: Quote Verification  →  Gate B: Missing-Decision Rules (lib/verifier.ts)
  │
  ▼
Editable Brief, Checklist & Client Questions
```

### API Endpoint

`POST /api/analyze` accepts `{ "requestText": "..." }` and returns `200 OK` with `AnalysisResult` (`originalRequest`, `projectType`, `confirmed`, `unclear`, `unsupported`, `missingDecisions`, `brief`, `checklist`, `clientQuestions`, `verificationSummary`, and `meta`).

Errors return structured `{ error: { code, message, retryable } }` with HTTP `400`, `429`, `502`, `503`, or `504`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework & API | Next.js 15 (App Router), React 19, TypeScript 5.8 |
| Styling | Tailwind CSS v4 |
| Validation | Zod 3 |
| Primary AI | Google Gemini API (`@google/genai`, model via `GEMINI_MODEL`) |
| Optional Backup AI | Groq Chat Completions API (model via `GROQ_MODEL`) |
| Persistence / Auth | None (ephemeral processing, no login) |
| Hosting | Vercel |

---

## Getting Started

```bash
git clone https://github.com/neerjain2008/briefready.git
cd briefready
npm install
cp .env.example .env.local
```

Configure `.env.local` (never commit it):

| Variable | Required | Purpose |
| --- | :---: | --- |
| `GEMINI_API_KEY` | Yes | Server-side Google AI Studio API key |
| `GEMINI_MODEL` | Yes | Active Gemini model ID (tested with `gemini-3.5-flash-lite`) |
| `GROQ_API_KEY` | No | Optional backup key for transient Gemini failures |
| `GROQ_MODEL` | No | Defaults to `openai/gpt-oss-120b` |
| `ANALYZE_TIMEOUT_MS` | No | Per-call timeout in ms (default `20000`, range `3000–60000`) |

Start the dev server:

```bash
npm run dev
```

Visit `http://localhost:3000`. To deploy on Vercel, import the repository with root directory `/`, add the environment variables above under `Production`, and verify the public URL in an Incognito window.

---

## Testing

```bash
npm run typecheck
npm test
npm run build
```

- **Automated tests:** `19/19` passing (`8` verifier/Gate A/B tests + `11` mocked provider retry, timeout-abort, fallback, and error-mapping tests).
- **Live production evaluation:** All 10 evaluation cases completed with their expected HTTP outcomes against `https://briefready-neer7.vercel.app/api/analyze` (~41s total, including Hinglish, non-website logo design, prompt injection, and invalid input rejection). Detailed extraction accuracy and limitations are documented separately in [docs/TESTING.md](docs/TESTING.md).
- **Automatic failover check:** Verified locally with a transient Gemini failure automatically falling back to Groq (`openai/gpt-oss-120b`).
- **User testing:** `5` real responses collected on `28 Dec 2026` (`4.6/5` mean clarity, `3/3` desktop smooth editing vs. `2/2` phone minor friction) — led directly to tighter mobile spacing, multi-line mobile edit fields, inline instructions, section jump links, and an `Unconfirmed Only` brief filter.

Full unedited test matrices, latency logs, model availability notes, and reproduction commands live in **[docs/TESTING.md](docs/TESTING.md)**.

---

## Limitations

- **Quote presence ≠ interpretation correctness:** Gate A proves a cited phrase exists verbatim in the original text. It cannot guarantee the AI interpreted that phrase accurately — human review remains necessary before sending anything to a client.
- **External AI privacy:** Free-tier LLM APIs may retain or review prompts under provider terms. Do not paste confidential, personal, or NDA-protected requests.
- **No persistence:** Refreshing the page clears the session by design.
- **Layered prompt-injection defense:** Untrusted input is validated server-side, kept secret-free, schema-checked, quote-verified, and reviewed by a human, though no LLM prompt setup can guarantee total immunity.
- **Basic conflict handling:** Contradictory clauses are flagged as `Unclear` today; dedicated contradiction analysis is planned for Round 3.

---

## Team & Credits

**Team ByteSizedBrain**

| Member | Assigned Role & Responsibilities | Round 2 Status |
| --- | --- | --- |
| **Neer** | Tech Lead & Full-Stack Developer — architecture, frontend, backend, AI integration, verification gates, testing, deployment, technical docs | Built, verified (`19/19` unit tests, 10-case live eval), and deployed the Round 2 MVP to Vercel |
| **Janhavi** | Research & Communication Lead — user research, usability testing, feedback collection, UX writing, presentation, updated project PDF | Round 1 pitch/presentation completed; collected **5 real Round 2 user testing responses** (`28 Dec 2026`); updated Round 2 project PDF is **in progress** |

**Changes since Round 1:** Consolidated the backend into Next.js App Router API routes (single repository, no CORS setup) instead of a separate FastAPI service, updated the team roster to two members, and added per-item Evidence Status indicators.

**AI Assistance & Third-Party Disclosure:** Significant portions of the Round 2 application code, Gate A/B verifier, tests, UI styling, and documentation were drafted and built with **Antigravity** (AI coding assistant) during the official build window (`28 Dec 2026, 10:00 AM IST` onward). Team ByteSizedBrain set product direction and requirements, configured live Gemini/Groq credentials and Vercel deployment, ran real Google Form user testing and Android Chrome verification, reviewed all changes, and owns all final submission decisions. Built with open-source packages (`next`, `react`, `zod`, `@google/genai`, `tailwindcss`, `typescript`) and the Google Gemini / Groq APIs.

---

## Roadmap (Round 3)

1. **Interactive bidirectional source highlighting** — selecting a requirement spotlights its exact phrase in the preserved original request.
2. **Dedicated contradiction & scope-conflict detection** — pairs conflicting clauses (e.g., *"simple 1-page site"* vs. *"CMS, checkout, and login"*) with clear explanations and follow-up questions.
3. **Question priority ranking & Markdown export** — ranks client questions by delivery impact (`P1–P4`) and exports structured `.md` briefs and checklists.
