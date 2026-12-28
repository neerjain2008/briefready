import type {
  EditableBrief,
  EditableChecklistItem,
  ProjectType,
  RawAnalysis,
  VerifiedRequirement,
} from "./schema.ts";

export const TBC_VALUE = "To be confirmed";

/** Normalize text for Gate A quote-existence matching without altering original display text. */
export function normalizeForQuoteMatch(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00A0\s]+/g, " ")
    .trim()
    .toLowerCase();
}

/** Check whether a claimed verbatim quote exists inside the original client message. */
export function quoteExistsInSource(sourceText: string, quote: string): boolean {
  const cleanQuote = normalizeForQuoteMatch(quote).replace(/^["']+|["']+$/g, "").trim();
  if (cleanQuote.length < 2) {
    return false;
  }
  const normalizedSource = normalizeForQuoteMatch(sourceText);
  if (normalizedSource.includes(cleanQuote)) {
    return true;
  }

  // Fallback: tolerate minor trailing/surrounding punctuation differences only.
  const strippedQuote = cleanQuote.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (strippedQuote.length >= 2 && normalizedSource.includes(strippedQuote)) {
    return true;
  }
  return false;
}

const VAGUE_TERM_PATTERNS = [
  /\bmodern\b/i,
  /\bsimple\b/i,
  /\basap\b/i,
  /\bquickly\b/i,
  /\bfast\b/i,
  /\burgent(ly)?\b/i,
  /\bsoon\b/i,
  /\bnice\b/i,
  /\bclean\b/i,
  /\bprofessional\b/i,
  /\bsleek\b/i,
  /\bminimal(ist)?\b/i,
  /\bmast\b/i,
  /\bnext week\b/i,
  /\bpremium\b/i,
  /\buser[- ]friendly\b/i,
  /\baffordable\b/i,
  /\bpop\b/i,
];

function containsVagueTerm(text: string): boolean {
  return VAGUE_TERM_PATTERNS.some((re) => re.test(text));
}

function isUnconfirmedText(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return true;
  return (
    normalized === "to be confirmed" ||
    normalized === "tbc" ||
    normalized === "tbd" ||
    normalized === "n/a" ||
    normalized === "none" ||
    normalized === "not specified" ||
    normalized === "not stated" ||
    normalized === "unknown"
  );
}

/** Detect simple explicit date patterns so vague phrases ("ASAP", "next week") stay TBC. */
function hasConcreteDeadline(text: string): boolean {
  const lower = text.toLowerCase();
  const explicitDate =
    /\b(\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?|\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(\s+\d{4})?|(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(,?\s+\d{4})?|20\d{2}-\d{2}-\d{2}|by\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+\d{1,2})\b/i;
  if (explicitDate.test(text)) return true;
  if (/\bin\s+\d+\s+(day|days|week|weeks|month|months)\b/i.test(lower)) return true;
  if (/\bwithin\s+\d+\s+(day|days|week|weeks|month|months)\b/i.test(lower)) return true;
  return false;
}

interface MissingCheck {
  topic: string;
  reason: string;
  keywords: RegExp;
  types: ProjectType[];
}

const PROJECT_TYPE_MISSING_CHECKS: MissingCheck[] = [
  {
    topic: "Exact deadline or target date",
    reason: "No specific delivery date or timeframe is confirmed in the request.",
    keywords: /\b(\d{1,2}[\/\-]\d{1,2}|\d+\s+(days?|weeks?|months?)|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|20\d{2})\b/i,
    types: ["website", "web_app", "mobile_app", "design_branding", "content_video", "other"],
  },
  {
    topic: "Visual style / brand direction",
    reason: "Design references, colours, or tone are not clearly specified.",
    keywords: /\b(brand guidelines|figma|colour palette|color palette|style guide|reference site|dark mode|light mode)\b/i,
    types: ["website", "web_app", "mobile_app", "design_branding", "content_video"],
  },
  {
    topic: "Page names or screen list",
    reason: "The exact pages or views to build are not named.",
    keywords: /\b(home|about|contact page|pricing|blog|faq|services|login|dashboard|checkout|screens?|onboarding)\b/i,
    types: ["website", "web_app", "mobile_app"],
  },
  {
    topic: "Content & asset ownership",
    reason: "It is unclear who will supply final copy, images, or source files.",
    keywords: /\b(we will provide|i will provide|client provides|copy ready|content ready|assets provided|we have the text|copy included)\b/i,
    types: ["website", "web_app", "mobile_app", "content_video"],
  },
  {
    topic: "Hosting & deployment responsibility",
    reason: "No owner is specified for domain, hosting, or deployment.",
    keywords: /\b(host|hosting|vercel|netlify|aws|domain|deploy|dns|server)\b/i,
    types: ["website", "web_app"],
  },
  {
    topic: "Target platforms & store submission",
    reason: "Supported OS versions (iOS/Android) and release ownership are unstated.",
    keywords: /\b(ios|android|app store|play store|react native|flutter|swift|kotlin)\b/i,
    types: ["mobile_app"],
  },
  {
    topic: "Deliverable file formats & usage rights",
    reason: "Required export formats (SVG, PNG, PDF, source files) are not defined.",
    keywords: /\b(svg|png|pdf|ai file|figma|psd|eps|vector|print|digital|source files?)\b/i,
    types: ["design_branding"],
  },
  {
    topic: "Final format, aspect ratio & length",
    reason: "Target duration, resolution, or platform format is not stated.",
    keywords: /\b(16:9|9:16|1:1|4k|1080p|youtube|reel|shorts|seconds?|minutes?|words?)\b/i,
    types: ["content_video"],
  },
  {
    topic: "Acceptance criteria & revision limit",
    reason: "Definition of done and included revision rounds are not stated.",
    keywords: /\b(acceptance criteria|definition of done|revision|revisions|sign[- ]off|milestone)\b/i,
    types: ["website", "web_app", "mobile_app", "design_branding", "content_video", "other"],
  },
];

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export interface VerificationOutput {
  originalRequest: string;
  projectType: ProjectType;
  confirmed: VerifiedRequirement[];
  unclear: VerifiedRequirement[];
  unsupported: VerifiedRequirement[];
  missingDecisions: Array<{ topic: string; reason: string }>;
  brief: EditableBrief;
  checklist: EditableChecklistItem[];
  clientQuestions: string[];
  verificationSummary: {
    totalExtracted: number;
    sourceVerifiedCount: number;
    needsReviewCount: number;
    unsupportedExcludedCount: number;
    tbcFieldsApplied: string[];
  };
}

/**
 * Run deterministic Gate A (source-evidence check) and Gate B (project-type-aware TBC rules)
 * over validated LLM output. Quote existence does NOT guarantee interpretation accuracy.
 */
export function verifyAndSanitizeAnalysis(
  originalRequest: string,
  raw: RawAnalysis
): VerificationOutput {
  const confirmed: VerifiedRequirement[] = [];
  const unclear: VerifiedRequirement[] = [];
  const unsupported: VerifiedRequirement[] = [];

  raw.requirements.forEach((req, idx) => {
    const quoteMatched = quoteExistsInSource(originalRequest, req.sourceQuote);
    const id = `req-${idx + 1}`;

    if (!quoteMatched) {
      unsupported.push({
        ...req,
        id,
        quoteMatched: false,
        evidenceStatus: "unsupported",
        verificationNote:
          "Quoted phrase was not found verbatim in the original request; excluded from confirmed requirements.",
      });
      return;
    }

    const vagueDeadline = req.category === "deadline" && !hasConcreteDeadline(req.sourceQuote);
    const vagueStyleOrTerm = req.classification === "unclear" || containsVagueTerm(req.sourceQuote);

    if (req.classification === "unclear" || vagueDeadline || (req.category === "style" && vagueStyleOrTerm)) {
      unclear.push({
        ...req,
        id,
        classification: "unclear",
        quoteMatched: true,
        evidenceStatus: "interpretation_needs_review",
        verificationNote:
          "Quote found in original request, but wording is ambiguous or open to interpretation — human review required.",
      });
    } else {
      confirmed.push({
        ...req,
        id,
        classification: "confirmed",
        quoteMatched: true,
        evidenceStatus: "source_verified",
        verificationNote:
          "Supporting phrase exists in original request. Quote presence confirms source text only — verify interpretation.",
      });
    }
  });

  // Gate B: Build project-type-aware missing decisions without asking website questions for unrelated briefs.
  const existingTopics = new Set(raw.missingDecisions.map((m) => m.topic.toLowerCase()));
  const missingDecisions = [...raw.missingDecisions];

  for (const check of PROJECT_TYPE_MISSING_CHECKS) {
    if (!check.types.includes(raw.projectType)) continue;
    const alreadyCovered = [...existingTopics].some((t) =>
      t.includes(check.topic.split(" ")[0].toLowerCase()) ||
      (check.topic.includes("Hosting") && t.includes("host")) ||
      (check.topic.includes("Content") && (t.includes("content") || t.includes("copy"))) ||
      (check.topic.includes("deadline") && (t.includes("deadline") || t.includes("date") || t.includes("timeline"))) ||
      (check.topic.includes("Page names") && (t.includes("page") || t.includes("screen"))) ||
      (check.topic.includes("style") && (t.includes("style") || t.includes("design") || t.includes("brand"))) ||
      (check.topic.includes("file formats") && (t.includes("format") || t.includes("file"))) ||
      (check.topic.includes("platform") && (t.includes("platform") || t.includes("ios") || t.includes("android"))) ||
      (check.topic.includes("aspect ratio") && (t.includes("duration") || t.includes("length") || t.includes("ratio") || t.includes("format"))) ||
      (check.topic.includes("Acceptance") && (t.includes("done") || t.includes("acceptance") || t.includes("revision")))
    );
    if (!alreadyCovered && !check.keywords.test(originalRequest)) {
      missingDecisions.push({ topic: check.topic, reason: check.reason });
      existingTopics.add(check.topic.toLowerCase());
    }
  }

  // Gate B: Enforce "To be confirmed" on unconfirmed or ungrounded brief fields.
  const tbcFieldsApplied: string[] = [];
  const brief: EditableBrief = { ...raw.brief };

  if (!confirmed.some((r) => r.category === "deadline") && !hasConcreteDeadline(originalRequest)) {
    brief.deadline = TBC_VALUE;
    tbcFieldsApplied.push("deadline");
  } else if (isUnconfirmedText(brief.deadline)) {
    brief.deadline = TBC_VALUE;
    tbcFieldsApplied.push("deadline");
  }

  if (!confirmed.some((r) => r.category === "style") || isUnconfirmedText(brief.styleOrDirection)) {
    brief.styleOrDirection = TBC_VALUE;
    tbcFieldsApplied.push("styleOrDirection");
  }

  if (!confirmed.some((r) => r.category === "responsibility") || isUnconfirmedText(brief.responsibilities)) {
    brief.responsibilities = TBC_VALUE;
    tbcFieldsApplied.push("responsibilities");
  }

  if (isUnconfirmedText(brief.acceptanceCriteria)) {
    brief.acceptanceCriteria = TBC_VALUE;
    tbcFieldsApplied.push("acceptanceCriteria");
  }

  if (isUnconfirmedText(brief.constraints)) {
    brief.constraints = TBC_VALUE;
    tbcFieldsApplied.push("constraints");
  }

  if (!confirmed.some((r) => r.category === "feature") && isUnconfirmedText(brief.features)) {
    brief.features = TBC_VALUE;
    tbcFieldsApplied.push("features");
  }

  if (confirmed.length === 0 && isUnconfirmedText(brief.scopeAndDeliverables)) {
    brief.scopeAndDeliverables = TBC_VALUE;
    tbcFieldsApplied.push("scopeAndDeliverables");
  }

  // Verify deliverables checklist — unmatched confirmed items are demoted to TBC or excluded from confirmed.
  const checklist: EditableChecklistItem[] = raw.checklist.map((item, idx) => {
    const matched = quoteExistsInSource(originalRequest, item.sourceQuote);
    if (item.status === "confirmed" && matched) {
      return {
        id: `chk-${idx + 1}`,
        text: item.text,
        status: "confirmed",
        completed: false,
        sourceQuote: item.sourceQuote,
        evidenceStatus: "source_verified",
      };
    }
    if (item.status === "confirmed" && !matched) {
      return {
        id: `chk-${idx + 1}`,
        text: `${item.text} (unverified — review)`,
        status: "tbc",
        completed: false,
        sourceQuote: item.sourceQuote,
        evidenceStatus: "unsupported",
      };
    }
    return {
      id: `chk-${idx + 1}`,
      text: item.text,
      status: "tbc",
      completed: false,
      sourceQuote: item.sourceQuote,
      evidenceStatus: matched ? "interpretation_needs_review" : "unsupported",
    };
  });

  // Ensure client questions are concise and non-empty.
  const fallbackQuestions = missingDecisions.slice(0, 5).map((m) => `Could you clarify: ${m.topic.toLowerCase()}?`);
  const clientQuestions = dedupeStrings(
    raw.clientQuestions.length > 0 ? raw.clientQuestions : fallbackQuestions
  ).slice(0, 8);

  return {
    originalRequest,
    projectType: raw.projectType,
    confirmed,
    unclear,
    unsupported,
    missingDecisions,
    brief,
    checklist,
    clientQuestions,
    verificationSummary: {
      totalExtracted: raw.requirements.length,
      sourceVerifiedCount: confirmed.length,
      needsReviewCount: unclear.length,
      unsupportedExcludedCount: unsupported.length,
      tbcFieldsApplied: dedupeStrings(tbcFieldsApplied),
    },
  };
}
