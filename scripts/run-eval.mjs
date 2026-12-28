/**
 * Run all 10 evaluation prompts from tests/cases.json against a live BriefReady server.
 * Usage:
 *   npm run dev   # (with real GEMINI_API_KEY and GEMINI_MODEL in .env.local)
 *   node scripts/run-eval.mjs [http://localhost:3000]
 *
 * Outputs real, unedited pass/fail observations for README / Round 2 documentation.
 */
import fs from "node:fs";
import path from "node:path";

const baseUrl = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const casesPath = path.join(process.cwd(), "tests", "cases.json");
const cases = JSON.parse(fs.readFileSync(casesPath, "utf8"));

console.log(`Running ${cases.length} live evaluation cases against ${baseUrl}/api/analyze ...\n`);

for (const c of cases) {
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestText: c.text }),
    });
    const elapsed = Date.now() - start;
    const body = await res.json();

    if (!res.ok) {
      console.log(`[HTTP ${res.status}] ${c.id} (${elapsed}ms) -> ${body?.error?.code}: ${body?.error?.message}`);
      continue;
    }

    const sum = body.verificationSummary;
    console.log(
      `[HTTP 200] ${c.id} (${elapsed}ms) | type=${body.projectType} | provider=${body.meta.provider}${body.meta.fallbackUsed ? " (fallback)" : ""} | verified=${sum.sourceVerifiedCount} unclear=${sum.needsReviewCount} excluded=${sum.unsupportedExcludedCount} missing=${body.missingDecisions.length} | deadline="${body.brief.deadline}"`
    );
  } catch (err) {
    console.log(`[ERR] ${c.id} -> ${err instanceof Error ? err.message : String(err)}`);
  }
}
