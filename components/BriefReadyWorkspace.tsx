"use client";

import { useState, useRef } from "react";
import {
  MAX_REQUEST_CHARS,
  MIN_REQUEST_CHARS,
  type AnalysisResult,
  type EditableBrief,
  type EditableChecklistItem,
  type VerifiedRequirement,
} from "@/lib/schema";
import { SAMPLE_REQUESTS } from "@/lib/samples";
import {
  formatAllText,
  formatBriefText,
  formatChecklistText,
  formatQuestionsText,
} from "@/lib/format";
import { EvidenceBadge } from "./EvidenceBadge";
import { CopyButton } from "./CopyButton";

const BRIEF_FIELDS: Array<{
  key: keyof EditableBrief;
  label: string;
  multiline?: boolean;
}> = [
  { key: "projectTitle", label: "Project Title" },
  { key: "summary", label: "Summary", multiline: true },
  { key: "scopeAndDeliverables", label: "Scope & Deliverables", multiline: true },
  { key: "features", label: "Features", multiline: true },
  { key: "styleOrDirection", label: "Design / Style Direction" },
  { key: "constraints", label: "Constraints" },
  { key: "deadline", label: "Deadline" },
  { key: "responsibilities", label: "Responsibilities" },
  { key: "acceptanceCriteria", label: "Acceptance Criteria" },
];

const PROJECT_TYPE_LABELS: Record<string, string> = {
  website: "Website",
  web_app: "Web Application",
  mobile_app: "Mobile App",
  design_branding: "Design / Branding",
  content_video: "Content / Video",
  other: "General Project",
};

interface ApiErrorState {
  message: string;
  code: string;
  retryable: boolean;
}

function isTbc(value: string): boolean {
  const norm = value.trim().toLowerCase();
  return norm === "to be confirmed" || norm === "tbc" || norm === "tbd";
}

function RequirementRow({ req }: { req: VerifiedRequirement }) {
  const isUnclear = req.evidenceStatus === "interpretation_needs_review";
  const isUnsupported = req.evidenceStatus === "unsupported";
  return (
    <li
      className={`border-b border-rule py-3.5 last:border-b-0 ${
        isUnclear ? "border-l-2 border-l-vermilion bg-vermilion-soft/45 pl-3 pr-2" : ""
      } ${isUnsupported ? "border-l-2 border-l-vermilion/60 bg-surface pl-3 pr-2" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
          {req.category}
        </span>
        <EvidenceBadge status={req.evidenceStatus} />
      </div>
      <p className="mt-1.5 text-[15px] font-semibold leading-snug text-ink">{req.text}</p>
      {req.sourceQuote ? (
        <p className="mt-1.5 font-serif text-[14px] italic text-charcoal">
          Source:{" "}
          <span
            className={`px-1 ${
              isUnclear
                ? "bg-vermilion-soft text-vermilion"
                : isUnsupported
                ? "bg-paper-alt text-muted line-through"
                : "bg-paper-alt text-ink"
            }`}
          >
            &ldquo;{req.sourceQuote}&rdquo;
          </span>
        </p>
      ) : (
        <p className="mt-1.5 font-mono text-xs text-vermilion">
          No verbatim supporting quote provided.
        </p>
      )}
      {req.note ? <p className="mt-1 text-[13px] leading-relaxed text-muted">{req.note}</p> : null}
      <p className="mt-1 font-mono text-[11px] text-muted">{req.verificationNote}</p>
    </li>
  );
}

export function BriefReadyWorkspace() {
  const [requestText, setRequestText] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<ApiErrorState | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  // Editable state decoupled from raw analysis so user edits are preserved cleanly.
  const [editableBrief, setEditableBrief] = useState<EditableBrief | null>(null);
  const [editableChecklist, setEditableChecklist] = useState<EditableChecklistItem[]>([]);
  const [editableQuestions, setEditableQuestions] = useState<string[]>([]);
  const [newChecklistText, setNewChecklistText] = useState("");
  const [newQuestionText, setNewQuestionText] = useState("");
  const [briefFilter, setBriefFilter] = useState<"all" | "tbc">("all");
  const [hasEdits, setHasEdits] = useState(false);

  // Pending overwrite confirmation if user edited outputs before re-analysing.
  const [pendingAction, setPendingAction] = useState<
    { type: "analyze"; text: string } | { type: "reset" } | null
  >(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);

  function validateLocally(text: string): string | null {
    const trimmed = text.trim();
    if (!trimmed) {
      return "Please paste a client project request before analysing.";
    }
    if (trimmed.length < MIN_REQUEST_CHARS) {
      return `Please enter at least ${MIN_REQUEST_CHARS} characters so there is enough context to review.`;
    }
    if (trimmed.length > MAX_REQUEST_CHARS) {
      return `Request is too long (maximum ${MAX_REQUEST_CHARS.toLocaleString()} characters).`;
    }
    return null;
  }

  async function runAnalysis(textToAnalyze: string) {
    const err = validateLocally(textToAnalyze);
    if (err) {
      setValidationError(err);
      textareaRef.current?.focus();
      return;
    }

    setValidationError(null);
    setApiError(null);
    setPendingAction(null);
    setLoading(true);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestText: textToAnalyze }),
      });

      let data: unknown;
      try {
        data = await res.json();
      } catch {
        setApiError({
          message: "Received an unreadable response from the server. Please try again.",
          code: "INVALID_RESPONSE",
          retryable: true,
        });
        return;
      }

      if (!res.ok) {
        const errBody = (data as { error?: { message?: string; code?: string; retryable?: boolean } })?.error;
        setApiError({
          message: errBody?.message || "Could not analyse the request. Please try again.",
          code: errBody?.code || "REQUEST_FAILED",
          retryable: Boolean(errBody?.retryable),
        });
        return;
      }

      const analysis = data as AnalysisResult;
      setResult(analysis);
      setRequestText(analysis.originalRequest);
      setEditableBrief({ ...analysis.brief });
      setEditableChecklist(analysis.checklist.map((item) => ({ ...item })));
      setEditableQuestions([...analysis.clientQuestions]);
      setBriefFilter("all");
      setHasEdits(false);

      window.setTimeout(() => {
        resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch {
      setApiError({
        message: "Network error — could not reach the analysis service. Check your connection and retry.",
        code: "NETWORK_ERROR",
        retryable: true,
      });
    } finally {
      setLoading(false);
    }
  }

  function requestAnalyze(textToAnalyze: string) {
    if (result && hasEdits) {
      setPendingAction({ type: "analyze", text: textToAnalyze });
      return;
    }
    void runAnalysis(textToAnalyze);
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    requestAnalyze(requestText);
  }

  function handleSampleClick(sampleText: string) {
    setRequestText(sampleText);
    setValidationError(null);
    requestAnalyze(sampleText);
  }

  function handleResetRequest() {
    if (result && hasEdits) {
      setPendingAction({ type: "reset" });
      return;
    }
    performReset();
  }

  function performReset() {
    setResult(null);
    setEditableBrief(null);
    setEditableChecklist([]);
    setEditableQuestions([]);
    setApiError(null);
    setValidationError(null);
    setHasEdits(false);
    setPendingAction(null);
    textareaRef.current?.focus();
  }

  function updateBriefField(key: keyof EditableBrief, value: string) {
    setEditableBrief((prev) => (prev ? { ...prev, [key]: value } : prev));
    setHasEdits(true);
  }

  function toggleChecklistCompleted(id: string) {
    setEditableChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item))
    );
    setHasEdits(true);
  }

  function updateChecklistText(id: string, text: string) {
    setEditableChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text } : item))
    );
    setHasEdits(true);
  }

  function toggleChecklistStatus(id: string) {
    setEditableChecklist((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: item.status === "confirmed" ? "tbc" : "confirmed" } : item
      )
    );
    setHasEdits(true);
  }

  function removeChecklistItem(id: string) {
    setEditableChecklist((prev) => prev.filter((item) => item.id !== id));
    setHasEdits(true);
  }

  function addChecklistItem() {
    const clean = newChecklistText.trim();
    if (!clean) return;
    setEditableChecklist((prev) => [
      ...prev,
      {
        id: `chk-user-${Date.now()}`,
        text: clean,
        status: "tbc",
        completed: false,
        sourceQuote: "",
        evidenceStatus: "interpretation_needs_review",
      },
    ]);
    setNewChecklistText("");
    setHasEdits(true);
  }

  function updateQuestion(index: number, value: string) {
    setEditableQuestions((prev) => prev.map((q, i) => (i === index ? value : q)));
    setHasEdits(true);
  }

  function removeQuestion(index: number) {
    setEditableQuestions((prev) => prev.filter((_, i) => i !== index));
    setHasEdits(true);
  }

  function addQuestion() {
    const clean = newQuestionText.trim();
    if (!clean) return;
    setEditableQuestions((prev) => [...prev, clean]);
    setNewQuestionText("");
    setHasEdits(true);
  }

  const charCount = requestText.length;
  const overLimit = charCount > MAX_REQUEST_CHARS;

  return (
    <div className="mx-auto grid w-full max-w-[1360px] grid-cols-1 gap-6 px-3 py-5 sm:gap-8 sm:px-6 sm:py-8 lg:grid-cols-12 lg:gap-10 lg:px-8">
      {/* LEFT COLUMN — Original Request */}
      <section aria-labelledby="input-heading" className="lg:col-span-5">
        <div className="lg:sticky lg:top-6">
          <div className="flex items-baseline justify-between border-b border-ink pb-2">
            <h2
              id="input-heading"
              className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink"
            >
              01 / Original Request
            </h2>
            <span
              className={`font-mono text-[11px] ${
                overLimit ? "font-semibold text-vermilion" : "text-muted"
              }`}
            >
              {charCount.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()}
            </span>
          </div>

          <p className="mt-2.5 text-[13px] leading-snug text-charcoal">
            <strong className="font-semibold text-ink">1.</strong> Paste a client message or tap a sample ·{" "}
            <strong className="font-semibold text-ink">2.</strong> Review what&rsquo;s verified vs. missing ·{" "}
            <strong className="font-semibold text-ink">3.</strong> Edit &amp; copy.
          </p>

          <form onSubmit={handleFormSubmit} className="mt-3 space-y-3.5 sm:mt-4 sm:space-y-4" noValidate>
            <div>
              <label htmlFor="client-request-input" className="sr-only">
                Paste a client project request
              </label>
              <textarea
                ref={textareaRef}
                id="client-request-input"
                name="requestText"
                value={requestText}
                onChange={(e) => {
                  setRequestText(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                rows={5}
                placeholder='Paste a client message, email, or chat thread — e.g. "Build me a modern portfolio website ASAP."'
                className="min-h-[124px] w-full resize-y border border-ink bg-surface p-3 font-serif text-[16px] leading-relaxed text-ink placeholder:text-muted/70 focus:border-vermilion focus:outline-none sm:min-h-[168px] sm:p-4"
                aria-invalid={Boolean(validationError || overLimit)}
                aria-describedby={validationError ? "input-error" : "privacy-note"}
                disabled={loading}
              />
            </div>

            {validationError ? (
              <p
                id="input-error"
                role="alert"
                className="border-l-2 border-vermilion bg-vermilion-soft px-3 py-2 text-[13px] font-medium text-vermilion"
              >
                {validationError}
              </p>
            ) : null}

            {/* Sample requests */}
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                Try a real sample (runs live AI analysis):
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SAMPLE_REQUESTS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSampleClick(sample.text)}
                    className="border border-rule bg-surface px-2.5 py-1.5 text-left font-mono text-[11px] font-semibold text-ink transition-colors hover:border-ink hover:bg-paper-alt disabled:opacity-50 cursor-pointer"
                  >
                    <span className="text-vermilion">{sample.tag}:</span> {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-w-[168px] items-center justify-center border border-ink bg-ink px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:border-vermilion hover:bg-vermilion disabled:cursor-wait disabled:opacity-70 cursor-pointer"
              >
                {loading ? "Analysing…" : result ? "Re-analyse →" : "Analyse Request →"}
              </button>

              {result ? (
                <button
                  type="button"
                  onClick={handleResetRequest}
                  disabled={loading}
                  className="border border-rule bg-transparent px-3.5 py-2.5 font-mono text-xs text-muted transition-colors hover:border-ink hover:text-ink cursor-pointer"
                >
                  Clear
                </button>
              ) : null}
            </div>

            {pendingAction ? (
              <div
                role="alertdialog"
                aria-label="Confirm replacing edited brief"
                className="border border-vermilion bg-vermilion-soft p-3.5 text-[13px] text-ink"
              >
                <p className="font-semibold">
                  You have edited the generated brief, checklist, or questions.
                </p>
                <p className="mt-0.5 text-charcoal">
                  {pendingAction.type === "reset"
                    ? "Clearing will discard those edits."
                    : "Re-analysing will replace your current edits with a fresh review."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (pendingAction.type === "reset") {
                        performReset();
                      } else {
                        void runAnalysis(pendingAction.text);
                      }
                    }}
                    className="border border-vermilion bg-vermilion px-3 py-1.5 font-mono text-xs font-semibold text-white cursor-pointer"
                  >
                    {pendingAction.type === "reset" ? "Discard & Clear" : "Replace & Analyse"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    className="border border-ink bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-ink cursor-pointer"
                  >
                    Keep Editing
                  </button>
                </div>
              </div>
            ) : null}

            <p id="privacy-note" className="text-[12px] leading-relaxed text-muted">
              <strong className="font-semibold text-ink">Privacy notice:</strong> Pasted text is
              sent to an external AI provider for analysis and is not stored by BriefReady. Avoid
              pasting confidential data, personal details, or NDA-protected content.
            </p>
          </form>

          {/* Locked verbatim original request preserved after analysis */}
          {result ? (
            <div className="mt-6 border border-ink bg-surface p-4">
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
                  Preserved Original Request
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  Locked
                </span>
              </div>
              <blockquote className="mt-3 whitespace-pre-wrap break-words font-serif text-[15px] italic leading-relaxed text-ink">
                &ldquo;{result.originalRequest}&rdquo;
              </blockquote>
              <p className="mt-3 border-t border-rule pt-2 font-mono text-[11px] leading-relaxed text-muted">
                Note: Quote matching verifies a phrase exists verbatim in this text — it cannot
                guarantee the AI interpreted its meaning correctly. Please review before sending.
              </p>
            </div>
          ) : null}
        </div>
      </section>

      {/* RIGHT COLUMN — Analysis Workspace */}
      <section
        ref={resultsTopRef}
        aria-labelledby="analysis-heading"
        className="lg:col-span-7"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink pb-2.5">
          <h2
            id="analysis-heading"
            className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink"
          >
            02 / Analysis Workspace
          </h2>
          {result ? (
            <span className="font-mono text-[11px] text-muted">
              {PROJECT_TYPE_LABELS[result.projectType] || result.projectType} ·{" "}
              {result.meta.provider}
              {result.meta.fallbackUsed ? " (fallback)" : ""}
              {hasEdits ? " · Edited" : ""}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-muted">
              Paste → Analyse → Verify → Edit → Copy
            </span>
          )}
        </div>

        {/* Loading state */}
        {loading ? (
          <div className="mt-6 space-y-4 border border-rule bg-surface p-6" role="status" aria-live="polite">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-vermilion">
              Analysing request &amp; running verification gates…
            </p>
            <div className="space-y-3 pt-2">
              <div className="br-loading-bar h-4 w-3/4 bg-paper-alt" />
              <div className="br-loading-bar h-4 w-full bg-paper-alt" />
              <div className="br-loading-bar h-4 w-5/6 bg-paper-alt" />
              <div className="br-loading-bar h-20 w-full bg-paper-alt" />
            </div>
          </div>
        ) : null}

        {/* Recoverable error state */}
        {!loading && apiError ? (
          <div
            role="alert"
            className="mt-6 border border-vermilion bg-vermilion-soft p-5 text-ink"
          >
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-vermilion">
              Analysis Error · {apiError.code}
            </p>
            <p className="mt-2 text-[15px] leading-relaxed">{apiError.message}</p>
            <p className="mt-1.5 text-[13px] text-charcoal">
              BriefReady never displays placeholder or fabricated AI results when a request fails.
            </p>
            {apiError.retryable ? (
              <button
                type="button"
                onClick={() => void runAnalysis(requestText)}
                className="mt-4 border border-ink bg-ink px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-paper hover:bg-vermilion hover:border-vermilion cursor-pointer"
              >
                Try Again →
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Empty state */}
        {!loading && !apiError && !result ? (
          <div className="mt-4 border border-rule bg-surface p-4 sm:mt-6 sm:p-8">
            <p className="font-serif text-[26px] italic leading-snug text-ink">
              &ldquo;Never present an assumption as a confirmed requirement.&rdquo;
            </p>
            <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-charcoal">
              Paste a vague chat or email request on the left, or pick one of the three samples to
              run a live analysis through two deterministic verification gates:
            </p>

            <div className="mt-6 divide-y divide-rule border-t border-b border-rule">
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-12 sm:gap-4">
                <span className="font-mono text-xs font-semibold text-vermilion sm:col-span-3">
                  GATE A · EVIDENCE
                </span>
                <p className="text-[14px] text-charcoal sm:col-span-9">
                  Normalises smart quotes, whitespace, casing, and line breaks to verify whether
                  each cited quote appears verbatim in the original message.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-12 sm:gap-4">
                <span className="font-mono text-xs font-semibold text-vermilion sm:col-span-3">
                  GATE B · TBC RULES
                </span>
                <p className="text-[14px] text-charcoal sm:col-span-9">
                  Keeps unconfirmed details marked <strong>To be confirmed</strong> and flags
                  project-type-aware missing decisions.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <EvidenceBadge status="source_verified" />
              <EvidenceBadge status="interpretation_needs_review" />
              <EvidenceBadge status="unsupported" />
            </div>
          </div>
        ) : null}

        {/* Verified Results Workspace */}
        {!loading && result && editableBrief ? (
          <div className="mt-4 space-y-6 sm:mt-6 sm:space-y-8">
            {/* Verification summary strip */}
            <div className="grid grid-cols-2 gap-px border border-ink bg-rule sm:grid-cols-4">
              <div className="bg-surface p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  ● Verified
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-ink">
                  {result.verificationSummary.sourceVerifiedCount}
                </p>
              </div>
              <div className="bg-surface p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-vermilion">
                  ▲ Needs Review
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-vermilion">
                  {result.verificationSummary.needsReviewCount}
                </p>
              </div>
              <div className="bg-surface p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  ✕ Excluded
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-ink">
                  {result.verificationSummary.unsupportedExcludedCount}
                </p>
              </div>
              <div className="bg-surface p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  ○ Missing
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-ink">
                  {result.missingDecisions.length}
                </p>
              </div>
            </div>

            {/* Copy Action Bar */}
            <div className="space-y-3 border-b border-rule pb-3.5 sm:pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton
                  label="Copy Brief"
                  getText={() => formatBriefText(editableBrief)}
                />
                <CopyButton
                  label="Copy Checklist"
                  getText={() => formatChecklistText(editableChecklist)}
                />
                <CopyButton
                  label="Copy Questions"
                  getText={() => formatQuestionsText(editableQuestions)}
                />
                <CopyButton
                  label="Copy All"
                  variant="primary"
                  getText={() =>
                    formatAllText(
                      result.originalRequest,
                      editableBrief,
                      editableChecklist,
                      editableQuestions
                    )
                  }
                />
              </div>
              <nav
                aria-label="Jump to analysis section"
                className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted"
              >
                <span className="uppercase tracking-wider">Jump:</span>
                <a href="#sec-confirmed" className="underline decoration-rule underline-offset-2 hover:text-ink">
                  Confirmed
                </a>
                <a href="#sec-unclear" className="underline decoration-rule underline-offset-2 hover:text-vermilion">
                  Unclear
                </a>
                <a href="#sec-missing" className="underline decoration-rule underline-offset-2 hover:text-ink">
                  Missing
                </a>
                <a href="#sec-brief" className="underline decoration-rule underline-offset-2 hover:text-ink">
                  Brief
                </a>
                <a href="#sec-checklist" className="underline decoration-rule underline-offset-2 hover:text-ink">
                  Checklist
                </a>
                <a href="#sec-questions" className="underline decoration-rule underline-offset-2 hover:text-ink">
                  Questions
                </a>
              </nav>
            </div>

            {/* 1. Confirmed Requirements */}
            <div id="sec-confirmed" className="scroll-mt-4">
              <div className="flex items-baseline justify-between border-b border-ink pb-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                  ● Confirmed Requirements ({result.confirmed.length})
                </h3>
                <span className="font-mono text-[11px] text-muted">Source-quoted</span>
              </div>
              {result.confirmed.length === 0 ? (
                <p className="py-3 text-[14px] italic text-muted">
                  No unambiguous requirements could be verified verbatim from this request.
                </p>
              ) : (
                <ul>
                  {result.confirmed.map((req) => (
                    <RequirementRow key={req.id} req={req} />
                  ))}
                </ul>
              )}
            </div>

            {/* 2. Unclear Requirements */}
            <div id="sec-unclear" className="scroll-mt-4">
              <div className="flex items-baseline justify-between border-b border-vermilion pb-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-vermilion">
                  ▲ Unclear Requirements ({result.unclear.length})
                </h3>
                <span className="font-mono text-[11px] text-muted">Needs clarification</span>
              </div>
              {result.unclear.length === 0 ? (
                <p className="py-3 text-[14px] italic text-muted">
                  No vague or ambiguous wording was flagged.
                </p>
              ) : (
                <ul>
                  {result.unclear.map((req) => (
                    <RequirementRow key={req.id} req={req} />
                  ))}
                </ul>
              )}
            </div>

            {/* 3. Unsupported claims excluded by Gate A */}
            {result.unsupported.length > 0 ? (
              <div className="border border-dashed border-vermilion bg-surface p-4">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-vermilion">
                  ✕ Excluded Unsupported Claims ({result.unsupported.length})
                </h3>
                <p className="mt-1 text-[13px] text-charcoal">
                  Gate A could not verify these quotes verbatim in your original request, so they
                  were kept out of the confirmed requirements list.
                </p>
                <ul className="mt-2">
                  {result.unsupported.map((req) => (
                    <RequirementRow key={req.id} req={req} />
                  ))}
                </ul>
              </div>
            ) : null}

            {/* 4. Missing Decisions */}
            <div id="sec-missing" className="scroll-mt-4">
              <div className="flex items-baseline justify-between border-b border-ink pb-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                  ○ Missing Decisions ({result.missingDecisions.length})
                </h3>
                <span className="font-mono text-[11px] text-muted">
                  Project-type aware
                </span>
              </div>
              {result.missingDecisions.length === 0 ? (
                <p className="py-3 text-[14px] italic text-muted">
                  No major missing decisions detected.
                </p>
              ) : (
                <ul className="divide-y divide-rule">
                  {result.missingDecisions.map((item, idx) => (
                    <li key={`${item.topic}-${idx}`} className="py-3">
                      <p className="text-[15px] font-semibold text-ink">○ {item.topic}</p>
                      <p className="mt-0.5 text-[13px] text-charcoal">{item.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 5. Editable Project Brief */}
            <div id="sec-brief" className="scroll-mt-4 border border-ink bg-surface p-3.5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink pb-2.5">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                  Editable Project Brief
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBriefFilter("all")}
                    aria-pressed={briefFilter === "all"}
                    className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase cursor-pointer ${
                      briefFilter === "all"
                        ? "border-ink bg-ink text-paper"
                        : "border-rule bg-surface text-muted hover:border-ink hover:text-ink"
                    }`}
                  >
                    All (9)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBriefFilter("tbc")}
                    aria-pressed={briefFilter === "tbc"}
                    className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase cursor-pointer ${
                      briefFilter === "tbc"
                        ? "border-vermilion bg-vermilion text-white"
                        : "border-rule bg-surface text-muted hover:border-vermilion hover:text-vermilion"
                    }`}
                  >
                    Unconfirmed Only
                  </button>
                </div>
              </div>
              <div className="mt-3.5 space-y-3.5 sm:mt-4 sm:space-y-4">
                {BRIEF_FIELDS.filter(({ key }) =>
                  briefFilter === "all" ? true : isTbc(editableBrief[key])
                ).map(({ key, label, multiline }) => {
                  const val = editableBrief[key];
                  const tbc = isTbc(val);
                  const inputId = `brief-field-${key}`;
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={inputId}
                          className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted"
                        >
                          {label}
                        </label>
                        {tbc ? (
                          <span className="bg-vermilion-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-vermilion">
                            Unconfirmed
                          </span>
                        ) : null}
                      </div>
                      {multiline ? (
                        <textarea
                          id={inputId}
                          rows={2}
                          value={val}
                          onChange={(e) => updateBriefField(key, e.target.value)}
                          className={`mt-1 w-full resize-y border px-2.5 py-2 text-[16px] leading-relaxed focus:outline-none sm:px-3 sm:text-[14px] ${
                            tbc
                              ? "border-vermilion-border bg-vermilion-soft/50 text-vermilion font-medium"
                              : "border-rule bg-white text-ink"
                          }`}
                        />
                      ) : (
                        <input
                          id={inputId}
                          type="text"
                          value={val}
                          onChange={(e) => updateBriefField(key, e.target.value)}
                          className={`mt-1 w-full border px-2.5 py-2 text-[16px] focus:outline-none sm:px-3 sm:text-[14px] ${
                            tbc
                              ? "border-vermilion-border bg-vermilion-soft/50 text-vermilion font-medium"
                              : "border-rule bg-white text-ink"
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
                {briefFilter === "tbc" &&
                BRIEF_FIELDS.every(({ key }) => !isTbc(editableBrief[key])) ? (
                  <p className="py-2 text-[13px] italic text-muted">
                    No unconfirmed fields remaining — switch back to All (9) to view everything.
                  </p>
                ) : null}
              </div>
            </div>

            {/* 6. Editable Deliverables Checklist */}
            <div id="sec-checklist" className="scroll-mt-4 border border-ink bg-surface p-3.5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink pb-2.5">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                  Deliverables Checklist ({editableChecklist.length})
                </h3>
                <span className="font-mono text-[11px] text-muted">
                  Check, edit, toggle TBC, or add items
                </span>
              </div>
              <ul className="mt-2.5 divide-y divide-rule sm:mt-3">
                {editableChecklist.map((item) => (
                  <li key={item.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:py-3">
                    <div className="flex flex-1 items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => toggleChecklistCompleted(item.id)}
                        aria-label={`Mark "${item.text}" complete`}
                        className="mt-1.5 h-4 w-4 shrink-0 accent-[#111110]"
                      />
                      <textarea
                        rows={1}
                        value={item.text}
                        onChange={(e) => updateChecklistText(item.id, e.target.value)}
                        aria-label="Edit deliverable item"
                        className={`w-full resize-y border border-transparent bg-transparent px-1.5 py-1 text-[16px] leading-snug hover:border-rule focus:border-ink focus:bg-white sm:text-[14px] ${
                          item.completed ? "text-muted line-through" : "text-ink"
                        }`}
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => toggleChecklistStatus(item.id)}
                        className={`border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase cursor-pointer sm:px-2 sm:py-0.5 ${
                          item.status === "confirmed"
                            ? "border-ink bg-ink text-paper"
                            : "border-vermilion bg-vermilion-soft text-vermilion"
                        }`}
                        title="Toggle between Confirmed and To be confirmed"
                      >
                        {item.status === "confirmed" ? "Confirmed" : "TBC"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeChecklistItem(item.id)}
                        aria-label={`Remove "${item.text}"`}
                        className="px-2 py-1 font-mono text-xs text-muted hover:text-vermilion cursor-pointer sm:px-1.5 sm:py-0.5"
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-col gap-2 border-t border-rule pt-3 sm:flex-row">
                <input
                  type="text"
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addChecklistItem();
                    }
                  }}
                  placeholder="Add a deliverable item…"
                  aria-label="Add new deliverable item"
                  className="flex-1 border border-rule bg-white px-3 py-2 text-[16px] text-ink placeholder:text-muted/70 sm:text-[14px]"
                />
                <button
                  type="button"
                  onClick={addChecklistItem}
                  className="border border-ink bg-surface px-4 py-2 font-mono text-xs font-semibold text-ink hover:bg-paper-alt cursor-pointer"
                >
                  + Add Item
                </button>
              </div>
            </div>

            {/* 7. Editable Client Questions */}
            <div id="sec-questions" className="scroll-mt-4 border border-ink bg-surface p-3.5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink pb-2.5">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                  Client Clarification Questions ({editableQuestions.length})
                </h3>
                <span className="font-mono text-[11px] text-muted">
                  Ready to send
                </span>
              </div>
              <ol className="mt-2.5 divide-y divide-rule sm:mt-3">
                {editableQuestions.map((q, idx) => (
                  <li key={`q-${idx}`} className="flex items-start gap-2 py-2.5 sm:gap-2.5">
                    <span className="mt-2 w-6 shrink-0 font-mono text-xs font-semibold text-vermilion">
                      {idx + 1}.
                    </span>
                    <textarea
                      rows={2}
                      value={q}
                      onChange={(e) => updateQuestion(idx, e.target.value)}
                      aria-label={`Edit question ${idx + 1}`}
                      className="flex-1 resize-y border border-transparent bg-transparent px-1.5 py-1 text-[16px] leading-snug text-ink hover:border-rule focus:border-ink focus:bg-white sm:text-[14px]"
                    />
                    <button
                      type="button"
                      onClick={() => removeQuestion(idx)}
                      aria-label={`Remove question ${idx + 1}`}
                      className="mt-1 px-2 py-1 font-mono text-xs text-muted hover:text-vermilion cursor-pointer sm:px-1.5 sm:py-0.5"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex flex-col gap-2 border-t border-rule pt-3 sm:flex-row">
                <input
                  type="text"
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addQuestion();
                    }
                  }}
                  placeholder="Add a clarification question…"
                  aria-label="Add new clarification question"
                  className="flex-1 border border-rule bg-white px-3 py-2 text-[16px] text-ink placeholder:text-muted/70 sm:text-[14px]"
                />
                <button
                  type="button"
                  onClick={addQuestion}
                  className="border border-ink bg-surface px-4 py-2 font-mono text-xs font-semibold text-ink hover:bg-paper-alt cursor-pointer"
                >
                  + Add Question
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
