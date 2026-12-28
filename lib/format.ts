import type { EditableBrief, EditableChecklistItem } from "./schema.ts";

export function formatBriefText(brief: EditableBrief): string {
  return [
    `PROJECT BRIEF: ${brief.projectTitle}`,
    "",
    `Summary: ${brief.summary}`,
    `Scope & Deliverables: ${brief.scopeAndDeliverables}`,
    `Features: ${brief.features}`,
    `Design / Style Direction: ${brief.styleOrDirection}`,
    `Constraints: ${brief.constraints}`,
    `Deadline: ${brief.deadline}`,
    `Responsibilities: ${brief.responsibilities}`,
    `Acceptance Criteria: ${brief.acceptanceCriteria}`,
  ].join("\n");
}

export function formatChecklistText(items: EditableChecklistItem[]): string {
  if (items.length === 0) return "DELIVERABLES CHECKLIST\n(No items listed)";
  const lines = items.map((item) => {
    const marker = item.completed ? "[x]" : "[ ]";
    const suffix = item.status === "tbc" ? " (To be confirmed)" : "";
    return `${marker} ${item.text}${suffix}`;
  });
  return ["DELIVERABLES CHECKLIST", "", ...lines].join("\n");
}

export function formatQuestionsText(questions: string[]): string {
  const clean = questions.map((q) => q.trim()).filter(Boolean);
  if (clean.length === 0) return "QUESTIONS FOR CLIENT\n(No questions listed)";
  return [
    "QUESTIONS FOR CLIENT",
    "",
    ...clean.map((q, i) => `${i + 1}. ${q}`),
  ].join("\n");
}

export function formatAllText(
  originalRequest: string,
  brief: EditableBrief,
  checklist: EditableChecklistItem[],
  questions: string[]
): string {
  return [
    formatBriefText(brief),
    "",
    formatChecklistText(checklist),
    "",
    formatQuestionsText(questions),
    "",
    "ORIGINAL CLIENT REQUEST",
    `"${originalRequest}"`,
  ].join("\n");
}
