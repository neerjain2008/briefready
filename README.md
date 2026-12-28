# BriefReady

**Clarity before code.** Turn vague client messages into editable, evidence-backed project briefs, deliverables checklists, and client questions — without silently inventing missing details.

**Event:** Hack the Future 2027 · Round 2: The Build (`28 Dec 2026, 10:00 AM IST → 31 Dec 2026, 10:00 AM IST`)  
**Team ByteSizedBrain:**
- **Neer** — Tech & Reliability Lead
- **Janhavi** — Research & Communication Lead

## Status
Repository initialized inside the official Round 2 build window. Core implementation (`Paste → Analyse → Verify → Edit → Copy`) coming next.

## Planned Architecture
- **App:** Next.js (App Router) + TypeScript + Tailwind CSS (single repository, deployed on Vercel)
- **AI Layer:** Server-side Gemini API (`process.env.GEMINI_MODEL`, verified active model ID) with strict JSON schema validation via `zod`
- **Evidence Checks:** Deterministic quote-existence verifier (Gate A) + `To be confirmed` defaults for missing fields (Gate B)
- **Per-Item Evidence Status:** `Source verified` · `Interpretation needs review` · `Unsupported — excluded from confirmed brief`
- **Storage:** None (ephemeral session processing; no login required)

## Disclosures (Submission Integrity)
This section will be updated throughout Round 2 with all open-source libraries, APIs, verified model IDs, and significant AI-assisted development tools (including Antigravity).
