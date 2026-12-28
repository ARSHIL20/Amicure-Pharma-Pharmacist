import { z } from "zod";
import { MongoIdSchema } from "../v2/base";

// ─── Insurance (/eligibility & /claims) ──────────────────────────────────────

export const V4EligibilityOutcomeSchema = z.enum([
  "ELIGIBLE",
  "INCONCLUSIVE",
  "NOT_ELIGIBLE",
  "PROVIDER_UNAVAILABLE",
]);
export type V4EligibilityOutcome = z.infer<typeof V4EligibilityOutcomeSchema>;

export const V4ClaimStatusSchema = z.enum([
  "SUBMITTED",
  "NEEDS_INFO",
  "APPROVED",
  "REJECTED",
  "SETTLED",
]);
export type V4ClaimStatus = z.infer<typeof V4ClaimStatusSchema>;

export const V4EligibilityCheckInputSchema = z.object({
  memberIdentifier: z.string().trim().min(4).max(40),
  partnerCode: z.string().trim().min(2).max(40).default("AB_PMJAY_PARTNER"),
  eligibilityConsentAccepted: z.literal(true, {
    errorMap: () => ({ message: "Explicit insurance eligibility check consent is required." }),
  }),
});
export type V4EligibilityCheckInput = z.infer<typeof V4EligibilityCheckInputSchema>;

export const V4CreateClaimInputSchema = z.object({
  eligibilityCheckId: MongoIdSchema,
  amountPaise: z.number().int().min(100),
  evidenceRecordIds: z.array(MongoIdSchema).min(1).max(20),
  notes: z.string().trim().min(3).max(400),
});
export type V4CreateClaimInput = z.infer<typeof V4CreateClaimInputSchema>;

export const V4ResubmitClaimInputSchema = z.object({
  expectedRevision: z.number().int().min(1),
  additionalEvidenceRecordIds: z.array(MongoIdSchema).min(1).max(20),
  responseNote: z.string().trim().min(2).max(400),
});
export type V4ResubmitClaimInput = z.infer<typeof V4ResubmitClaimInputSchema>;

// ─── Refill Drafts (/refill-drafts) & AYUSH ──────────────────────────────────

export const V4RefillDraftStatusSchema = z.enum([
  "PENDING_CONFIRMATION",
  "AMBIGUOUS_REQUIRES_SELECTION",
  "CONFIRMED",
  "BLOCKED",
  "CANCELLED",
]);
export type V4RefillDraftStatus = z.infer<typeof V4RefillDraftStatusSchema>;

export const V4CreateRefillDraftInputSchema = z.object({
  sourceChannel: z.enum(["ALEXA_LINKED", "GOOGLE_ASSISTANT_LINKED", "VOICE_INTENT"]),
  spokenText: z.string().trim().min(2).max(200),
});
export type V4CreateRefillDraftInput = z.infer<typeof V4CreateRefillDraftInputSchema>;

export const V4ConfirmRefillDraftInputSchema = z.object({
  expectedRevision: z.number().int().min(1),
  reauthenticated: z.literal(true, {
    errorMap: () => ({ message: "Recent customer reauthentication is required to confirm a refill draft." }),
  }),
  selectedMedicineId: MongoIdSchema,
  quantity: z.number().int().min(1).max(50),
  storeId: MongoIdSchema,
});
export type V4ConfirmRefillDraftInput = z.infer<typeof V4ConfirmRefillDraftInputSchema>;
