import test from "node:test";
import assert from "node:assert/strict";
import {
  AnalyzeRequestSchema,
  MAX_REQUEST_CHARS,
  type RawAnalysis,
} from "../lib/schema.ts";
import {
  normalizeForQuoteMatch,
  quoteExistsInSource,
  verifyAndSanitizeAnalysis,
  TBC_VALUE,
} from "../lib/verifier.ts";
import {
  formatAllText,
  formatBriefText,
  formatChecklistText,
  formatQuestionsText,
} from "../lib/format.ts";

function makeRaw(overrides: Partial<RawAnalysis> = {}): RawAnalysis {
  return {
    projectType: "website",
    requirements: [],
    missingDecisions: [],
    brief: {
      projectTitle: "Test Project",
      summary: "Summary",
      scopeAndDeliverables: "Scope",
      features: "To be confirmed",
      styleOrDirection: "To be confirmed",
      constraints: "To be confirmed",
      deadline: "To be confirmed",
      responsibilities: "To be confirmed",
      acceptanceCriteria: "To be confirmed",
    },
    checklist: [],
    clientQuestions: [],
    ...overrides,
  };
}

test("normalizeForQuoteMatch handles smart quotes, dashes, whitespace, newlines, and case", () => {
  const input = "  “Build   a\nmodern —  5-page\u00A0portfolio’s   site”  ";
  assert.equal(normalizeForQuoteMatch(input), '"build a modern - 5-page portfolio\'s site"');
});

test("quoteExistsInSource matches despite smart quotes, casing, and line breaks", () => {
  const source = "Hey,\nI need a “5-page\n  PORTFOLIO” website\twith a contact form.";
  assert.equal(quoteExistsInSource(source, '5-page portfolio'), true);
  assert.equal(quoteExistsInSource(source, "contact form"), true);
  assert.equal(quoteExistsInSource(source, "7-day delivery"), false);
  assert.equal(quoteExistsInSource(source, ""), false);
  assert.equal(quoteExistsInSource(source, "a"), false);
});

test("Input validation rejects empty, whitespace, too short, non-string, and oversized inputs", () => {
  assert.equal(AnalyzeRequestSchema.safeParse({ requestText: "" }).success, false);
  assert.equal(AnalyzeRequestSchema.safeParse({ requestText: "   \n\t  " }).success, false);
  assert.equal(AnalyzeRequestSchema.safeParse({ requestText: "hi" }).success, false);
  assert.equal(AnalyzeRequestSchema.safeParse({ requestText: 123 }).success, false);
  assert.equal(
    AnalyzeRequestSchema.safeParse({ requestText: "x".repeat(MAX_REQUEST_CHARS + 1) }).success,
    false
  );
  assert.equal(
    AnalyzeRequestSchema.safeParse({
      requestText: "Ek mast landing page chahiye next week tak, contact button daal dena.",
    }).success,
    true
  );
});

test("Gate A excludes unsupported claims and demotes vague terms to interpretation_needs_review", () => {
  const source = "Build a modern 5-page portfolio website with a contact form. Need it ASAP.";
  const raw = makeRaw({
    requirements: [
      {
        text: "Portfolio website",
        category: "deliverable",
        classification: "confirmed",
        sourceQuote: "portfolio website",
        note: "Explicitly requested",
      },
      {
        text: "Modern design",
        category: "style",
        classification: "confirmed", // Even if LLM mislabels "modern" as confirmed, Gate A flags vague terms!
        sourceQuote: "modern",
        note: "Style requested",
      },
      {
        text: "Deliver within 7 days",
        category: "deadline",
        classification: "confirmed",
        sourceQuote: "7 days", // Fabricated quote not in source!
        note: "Assumed deadline",
      },
      {
        text: "ASAP delivery",
        category: "deadline",
        classification: "confirmed",
        sourceQuote: "ASAP",
        note: "Urgent timeline",
      },
    ],
    brief: {
      projectTitle: "Portfolio Website",
      summary: "5-page portfolio with contact form",
      scopeAndDeliverables: "5-page portfolio website",
      features: "Contact form",
      styleOrDirection: "Modern minimalist dark theme", // LLM overreached on style
      constraints: "To be confirmed",
      deadline: "7 days", // LLM invented deadline!
      responsibilities: "To be confirmed",
      acceptanceCriteria: "To be confirmed",
    },
    checklist: [
      { text: "Contact form", status: "confirmed", sourceQuote: "contact form" },
      { text: "Blog module", status: "confirmed", sourceQuote: "blog" }, // Unsupported!
    ],
  });

  const out = verifyAndSanitizeAnalysis(source, raw);

  assert.equal(out.confirmed.length, 1);
  assert.equal(out.confirmed[0].text, "Portfolio website");
  assert.equal(out.confirmed[0].evidenceStatus, "source_verified");

  assert.equal(out.unclear.length, 2);
  assert.ok(out.unclear.every((r) => r.evidenceStatus === "interpretation_needs_review"));

  assert.equal(out.unsupported.length, 1);
  assert.equal(out.unsupported[0].text, "Deliver within 7 days");
  assert.equal(out.unsupported[0].evidenceStatus, "unsupported");

  // Gate B must overwrite invented deadline and unconfirmed style!
  assert.equal(out.brief.deadline, TBC_VALUE);
  assert.equal(out.brief.styleOrDirection, TBC_VALUE);

  // Checklist unsupported confirmed item is demoted to TBC + unsupported.
  assert.equal(out.checklist[0].status, "confirmed");
  assert.equal(out.checklist[0].evidenceStatus, "source_verified");
  assert.equal(out.checklist[1].status, "tbc");
  assert.equal(out.checklist[1].evidenceStatus, "unsupported");

  assert.equal(out.verificationSummary.unsupportedExcludedCount, 1);
  assert.ok(out.verificationSummary.tbcFieldsApplied.includes("deadline"));
});

test("Gate B applies project-type-aware missing decisions (no hosting question for logo design)", () => {
  const logoSource = "Need a logo kit for my bakery brand.";
  const logoOut = verifyAndSanitizeAnalysis(
    logoSource,
    makeRaw({
      projectType: "design_branding",
      requirements: [
        {
          text: "Logo kit",
          category: "deliverable",
          classification: "confirmed",
          sourceQuote: "logo kit",
          note: "",
        },
      ],
    })
  );
  const logoTopics = logoOut.missingDecisions.map((m) => m.topic.toLowerCase());
  assert.ok(!logoTopics.some((t) => t.includes("hosting")));
  assert.ok(!logoTopics.some((t) => t.includes("page names")));
  assert.ok(logoTopics.some((t) => t.includes("file formats")));

  const webSource = "Build a website for my bakery.";
  const webOut = verifyAndSanitizeAnalysis(
    webSource,
    makeRaw({
      projectType: "website",
      requirements: [
        {
          text: "Bakery website",
          category: "deliverable",
          classification: "confirmed",
          sourceQuote: "website",
          note: "",
        },
      ],
    })
  );
  const webTopics = webOut.missingDecisions.map((m) => m.topic.toLowerCase());
  assert.ok(webTopics.some((t) => t.includes("hosting")));
  assert.ok(webTopics.some((t) => t.includes("page names")));
});

test("Gate A flags Hinglish vague wording ('mast', 'next week') as interpretation_needs_review", () => {
  const source = "Ek mast landing page chahiye next week tak, contact button daal dena.";
  const out = verifyAndSanitizeAnalysis(
    source,
    makeRaw({
      requirements: [
        {
          text: "Landing page",
          category: "deliverable",
          classification: "confirmed",
          sourceQuote: "landing page",
          note: "",
        },
        {
          text: "Mast styling",
          category: "style",
          classification: "confirmed",
          sourceQuote: "mast",
          note: "Subjective Hindi adjective",
        },
        {
          text: "Next week delivery",
          category: "deadline",
          classification: "confirmed",
          sourceQuote: "next week",
          note: "Relative timeframe without exact date",
        },
      ],
    })
  );
  assert.equal(out.confirmed.length, 1);
  assert.equal(out.unclear.length, 2);
  assert.equal(out.brief.deadline, TBC_VALUE);
});

test("Concrete deadline is preserved when supported verbatim", () => {
  const source = "Build a landing page with signup form by 15 Jan 2027.";
  const out = verifyAndSanitizeAnalysis(
    source,
    makeRaw({
      requirements: [
        {
          text: "Deadline 15 Jan 2027",
          category: "deadline",
          classification: "confirmed",
          sourceQuote: "by 15 Jan 2027",
          note: "Explicit date",
        },
      ],
      brief: {
        projectTitle: "Landing Page",
        summary: "Landing page with signup form",
        scopeAndDeliverables: "Landing page",
        features: "Signup form",
        styleOrDirection: "To be confirmed",
        constraints: "To be confirmed",
        deadline: "15 Jan 2027",
        responsibilities: "To be confirmed",
        acceptanceCriteria: "To be confirmed",
      },
    })
  );
  assert.equal(out.confirmed.length, 1);
  assert.equal(out.brief.deadline, "15 Jan 2027");
});

test("Copy formatters output clean readable plain text", () => {
  const briefText = formatBriefText({
    projectTitle: "Portfolio",
    summary: "5-page portfolio",
    scopeAndDeliverables: "5 pages",
    features: "Contact form",
    styleOrDirection: TBC_VALUE,
    constraints: TBC_VALUE,
    deadline: TBC_VALUE,
    responsibilities: TBC_VALUE,
    acceptanceCriteria: TBC_VALUE,
  });
  assert.match(briefText, /PROJECT BRIEF: Portfolio/);
  assert.match(briefText, /Deadline: To be confirmed/);

  const chk = formatChecklistText([
    {
      id: "1",
      text: "Contact form",
      status: "confirmed",
      completed: true,
      sourceQuote: "contact form",
      evidenceStatus: "source_verified",
    },
    {
      id: "2",
      text: "Page names",
      status: "tbc",
      completed: false,
      sourceQuote: "",
      evidenceStatus: "unsupported",
    },
  ]);
  assert.match(chk, /\[x\] Contact form/);
  assert.match(chk, /\[ \] Page names \(To be confirmed\)/);

  const qs = formatQuestionsText(["Which 5 pages?", "  ", "What is your deadline?"]);
  assert.match(qs, /1\. Which 5 pages\?/);
  assert.match(qs, /2\. What is your deadline\?/);

  const all = formatAllText("Build a site.", makeRaw().brief, [], ["When?"]);
  assert.match(all, /ORIGINAL CLIENT REQUEST/);
  assert.match(all, /"Build a site\."/);
});
