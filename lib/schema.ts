import { z } from "zod";

export const MAX_REQUEST_CHARS = 5000;
export const MIN_REQUEST_CHARS = 8;

export const AnalyzeRequestSchema = z.object({
  requestText: z
    .string({ required_error: "Please paste a client project request." })
    .transform((val) => val.replace(/\r\n/g, "\n").trim())
    .refine((val) => val.length > 0, {
      message: "Please paste a client project request before analysing.",
    })
    .refine((val) => val.length >= MIN_REQUEST_CHARS, {
      message: `Please enter at least ${MIN_REQUEST_CHARS} characters so there is enough context to review.`,
    })
    .refine((val) => val.length <= MAX_REQUEST_CHARS, {
      message: `Request is too long (maximum ${MAX_REQUEST_CHARS.toLocaleString()} characters).`,
    }),
});

export const ProjectTypeSchema = z.enum([
  "website",
  "web_app",
  "mobile_app",
  "design_branding",
  "content_video",
  "other",
]);
export type ProjectType = z.infer<typeof ProjectTypeSchema>;

export const RequirementCategorySchema = z.enum([
  "deliverable",
  "feature",
  "constraint",
  "deadline",
  "responsibility",
  "style",
  "other",
]);
export type RequirementCategory = z.infer<typeof RequirementCategorySchema>;

export const RequirementClassificationSchema = z.enum(["confirmed", "unclear"]);

/** Schema sent to / validated from the LLM before deterministic Gate A & B checks. */
export const RawRequirementSchema = z.object({
  text: z.string().min(1).max(300),
  category: RequirementCategorySchema,
  classification: RequirementClassificationSchema,
  sourceQuote: z.string().max(400),
  note: z.string().max(320),
});

export const RawMissingDecisionSchema = z.object({
  topic: z.string().min(1).max(120),
  reason: z.string().min(1).max(300),
});

export const RawBriefSchema = z.object({
  projectTitle: z.string().min(1).max(160),
  summary: z.string().min(1).max(600),
  scopeAndDeliverables: z.string().min(1).max(800),
  features: z.string().min(1).max(600),
  styleOrDirection: z.string().min(1).max(300),
  constraints: z.string().min(1).max(400),
  deadline: z.string().min(1).max(200),
  responsibilities: z.string().min(1).max(400),
  acceptanceCriteria: z.string().min(1).max(400),
});

export const RawChecklistItemSchema = z.object({
  text: z.string().min(1).max(260),
  status: z.enum(["confirmed", "tbc"]),
  sourceQuote: z.string().max(300),
});

export const RawAnalysisSchema = z.object({
  projectType: ProjectTypeSchema,
  requirements: z.array(RawRequirementSchema).max(30),
  missingDecisions: z.array(RawMissingDecisionSchema).max(15),
  brief: RawBriefSchema,
  checklist: z.array(RawChecklistItemSchema).max(25),
  clientQuestions: z.array(z.string().min(1).max(260)).max(10),
});
export type RawAnalysis = z.infer<typeof RawAnalysisSchema>;

export const EvidenceStatusSchema = z.enum([
  "source_verified",
  "interpretation_needs_review",
  "unsupported",
]);
export type EvidenceStatus = z.infer<typeof EvidenceStatusSchema>;

export const VerifiedRequirementSchema = RawRequirementSchema.extend({
  id: z.string(),
  evidenceStatus: EvidenceStatusSchema,
  quoteMatched: z.boolean(),
  verificationNote: z.string(),
});
export type VerifiedRequirement = z.infer<typeof VerifiedRequirementSchema>;

export const EditableChecklistItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  status: z.enum(["confirmed", "tbc"]),
  completed: z.boolean(),
  sourceQuote: z.string(),
  evidenceStatus: EvidenceStatusSchema,
});
export type EditableChecklistItem = z.infer<typeof EditableChecklistItemSchema>;

export const VerifiedBriefSchema = z.object({
  projectTitle: z.string(),
  summary: z.string(),
  scopeAndDeliverables: z.string(),
  features: z.string(),
  styleOrDirection: z.string(),
  constraints: z.string(),
  deadline: z.string(),
  responsibilities: z.string(),
  acceptanceCriteria: z.string(),
});
export type EditableBrief = z.infer<typeof VerifiedBriefSchema>;

export const AnalysisResultSchema = z.object({
  originalRequest: z.string(),
  projectType: ProjectTypeSchema,
  confirmed: z.array(VerifiedRequirementSchema),
  unclear: z.array(VerifiedRequirementSchema),
  unsupported: z.array(VerifiedRequirementSchema),
  missingDecisions: z.array(RawMissingDecisionSchema),
  brief: VerifiedBriefSchema,
  checklist: z.array(EditableChecklistItemSchema),
  clientQuestions: z.array(z.string()),
  verificationSummary: z.object({
    totalExtracted: z.number(),
    sourceVerifiedCount: z.number(),
    needsReviewCount: z.number(),
    unsupportedExcludedCount: z.number(),
    tbcFieldsApplied: z.array(z.string()),
  }),
  meta: z.object({
    provider: z.enum(["gemini", "groq"]),
    model: z.string(),
    fallbackUsed: z.boolean(),
    analyzedAt: z.string(),
  }),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

/** Plain JSON Schema passed to Gemini / Groq structured output modes. */
export const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    projectType: {
      type: "string",
      enum: ["website", "web_app", "mobile_app", "design_branding", "content_video", "other"],
    },
    requirements: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          category: {
            type: "string",
            enum: ["deliverable", "feature", "constraint", "deadline", "responsibility", "style", "other"],
          },
          classification: {
            type: "string",
            enum: ["confirmed", "unclear"],
          },
          sourceQuote: { type: "string" },
          note: { type: "string" },
        },
        required: ["text", "category", "classification", "sourceQuote", "note"],
        additionalProperties: false,
      },
    },
    missingDecisions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          topic: { type: "string" },
          reason: { type: "string" },
        },
        required: ["topic", "reason"],
        additionalProperties: false,
      },
    },
    brief: {
      type: "object",
      properties: {
        projectTitle: { type: "string" },
        summary: { type: "string" },
        scopeAndDeliverables: { type: "string" },
        features: { type: "string" },
        styleOrDirection: { type: "string" },
        constraints: { type: "string" },
        deadline: { type: "string" },
        responsibilities: { type: "string" },
        acceptanceCriteria: { type: "string" },
      },
      required: [
        "projectTitle",
        "summary",
        "scopeAndDeliverables",
        "features",
        "styleOrDirection",
        "constraints",
        "deadline",
        "responsibilities",
        "acceptanceCriteria",
      ],
      additionalProperties: false,
    },
    checklist: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          status: { type: "string", enum: ["confirmed", "tbc"] },
          sourceQuote: { type: "string" },
        },
        required: ["text", "status", "sourceQuote"],
        additionalProperties: false,
      },
    },
    clientQuestions: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["projectType", "requirements", "missingDecisions", "brief", "checklist", "clientQuestions"],
  additionalProperties: false,
} as const;
