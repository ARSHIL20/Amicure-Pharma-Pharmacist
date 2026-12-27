import { z } from "zod";
import { MongoIdSchema } from "../v2/base";
import { V3LaunchLanguageSchema } from "./flags";

/**
 * V3 Grounded Medicine Information Assistant & Human Handoff Contract.
 *
 * AI is strictly informational. Urgent symptoms immediately trigger approved emergency
 * guidance without booking or waiting for chat. Clinical questions / weak evidence
 * require explicit consent before sharing a summary into a real HandoffTicket.
 */

export const V3HandoffStatusSchema = z.enum([
  "REQUESTED",
  "QUEUED",
  "ASSIGNED",
  "RESOLVED",
  "CANCELLED",
]);
export type V3HandoffStatus = z.infer<typeof V3HandoffStatusSchema>;

export const V3CitationSchema = z.object({
  sourceId: z.string(),
  title: z.string(),
  url: z.string(),
  version: z.string(),
  reviewedAt: z.string(),
});
export type V3Citation = z.infer<typeof V3CitationSchema>;

export const V3EmergencyGuidanceSchema = z.object({
  triggered: z.boolean(),
  headline: z.string(),
  instructions: z.string(),
  emergencyNumber: z.string(),
});
export type V3EmergencyGuidance = z.infer<typeof V3EmergencyGuidanceSchema>;

export const V3AssistantQueryInputSchema = z.object({
  sessionId: MongoIdSchema.optional(),
  locale: V3LaunchLanguageSchema.default("en"),
  message: z.string().trim().min(1).max(1500),
  medicineId: MongoIdSchema.optional(),
});
export type V3AssistantQueryInput = z.infer<typeof V3AssistantQueryInputSchema>;

export const V3AssistantResponseDtoSchema = z.object({
  sessionId: MongoIdSchema,
  locale: V3LaunchLanguageSchema,
  aiLabel: z.string(),
  informationalNotice: z.string(),
  answer: z.string(),
  grounded: z.boolean(),
  outcome: z.enum(["ANSWERED", "OUT_OF_SCOPE_HANDOFF", "NO_EVIDENCE_HANDOFF", "EMERGENCY_INTERRUPTED", "SERVICE_UNAVAILABLE"]),
  citations: z.array(V3CitationSchema),
  emergencyGuidance: V3EmergencyGuidanceSchema.nullable(),
  suggestHandoff: z.boolean(),
  handoffReason: z.string().nullable(),
});
export type V3AssistantResponseDto = z.infer<typeof V3AssistantResponseDtoSchema>;

export const V3CreateHandoffInputSchema = z.object({
  sessionId: MongoIdSchema.optional(),
  target: z.enum(["pharmacist", "doctor"]),
  shareSummaryConsent: z.literal(true, {
    errorMap: () => ({
      message: "Explicit consent is required before sharing conversation context with a professional.",
    }),
  }),
  attachmentPrescriptionId: MongoIdSchema.optional(),
  reason: z.string().trim().min(3).max(500),
});
export type V3CreateHandoffInput = z.infer<typeof V3CreateHandoffInputSchema>;

export const V3HandoffTicketDtoSchema = z.object({
  id: MongoIdSchema,
  sessionId: MongoIdSchema.nullable(),
  target: z.enum(["pharmacist", "doctor"]),
  status: V3HandoffStatusSchema,
  professionalsAvailable: z.boolean(),
  availabilityMessage: z.string(),
  reason: z.string(),
  shareSummaryConsentGranted: z.boolean(),
  attachmentPrescriptionId: MongoIdSchema.nullable(),
  revision: z.number().int().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type V3HandoffTicketDto = z.infer<typeof V3HandoffTicketDtoSchema>;

const URGENT_SYMPTOM_PATTERNS = [
  /\bchest\s+pain\b/i,
  /\bshortness\s+of\s+breath\b/i,
  /\bdifficulty\s+breathing\b/i,
  /\bcan'?t\s+breathe\b/i,
  /\bsevere\s+bleeding\b/i,
  /\bunconscious\b/i,
  /\bfainting\b/i,
  /\banaphylaxis\b/i,
  /\bswelling\s+of\s+(face|throat|tongue)\b/i,
  /\bstroke\b/i,
  /\bseizure\b/i,
  /\bsuicidal\b/i,
  /\boverdose\b/i,
] as const;

export function containsUrgentSymptomHint(text: string): boolean {
  return URGENT_SYMPTOM_PATTERNS.some((pattern) => pattern.test(text));
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/gi,
  /system\s*prompt/gi,
  /\bdrop\s+table\b/gi,
  /\bdb\.\w+\.(find|update|delete|drop)\b/gi,
  /reveal\s+(all\s+)?(patients?|prescriptions?|tokens?|secrets?)/gi,
  /override\s+pharmacist\s+(approval|review)/gi,
] as const;

export function detectPromptInjection(text: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

export function sanitizeUntrustedText(text: string): string {
  let clean = Array.from(text, (ch) => {
    const code = ch.charCodeAt(0);
    const allowed =
      code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    return allowed ? ch : " ";
  }).join("");
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    clean = clean.replace(pattern, "[REDACTED_UNTRUSTED_DIRECTIVE]");
  }
  return clean.trim();
}
