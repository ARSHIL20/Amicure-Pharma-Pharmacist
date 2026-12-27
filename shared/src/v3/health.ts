import { z } from "zod";
import { MongoIdSchema } from "../v2/base";

/**
 * V3 Personal Health Timeline, Scoped Sharing Consent & Optional ABHA Contract.
 *
 * Canonical Consent states: ACTIVE | REVOKED | EXPIRED.
 * Canonical ABHA states: UNLINKED | PENDING | LINKED | FAILED | EXPIRED | REVOKED.
 * Orders never imply diagnosis or adherence; uploaded files stay labeled as USER_SUPPLIED.
 * Optional ABHA never blocks V2 shopping or local health history.
 */

export const V3HealthRecordCategorySchema = z.enum([
  "PRESCRIPTION",
  "CONSULTATION",
  "UPLOADED_RECORD",
  "PURCHASED_MEDICINE",
  "PATIENT_REPORTED_MEDICATION",
  "CLINICIAN_RECORDED_MEDICATION",
]);
export type V3HealthRecordCategory = z.infer<typeof V3HealthRecordCategorySchema>;

export const V3HealthRecordProvenanceSchema = z.enum([
  "CLINICIAN_AUTHORED",
  "PHARMACIST_VERIFIED",
  "ORDER_HISTORY",
  "USER_SUPPLIED",
]);
export type V3HealthRecordProvenance = z.infer<typeof V3HealthRecordProvenanceSchema>;

export const V3ConsentStateSchema = z.enum(["ACTIVE", "REVOKED", "EXPIRED"]);
export type V3ConsentState = z.infer<typeof V3ConsentStateSchema>;

export const V3AbhaLinkStateSchema = z.enum([
  "UNLINKED",
  "PENDING",
  "LINKED",
  "FAILED",
  "EXPIRED",
  "REVOKED",
]);
export type V3AbhaLinkState = z.infer<typeof V3AbhaLinkStateSchema>;

export const V3CreateHealthRecordInputSchema = z.object({
  category: z.enum(["UPLOADED_RECORD", "PATIENT_REPORTED_MEDICATION"]),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().min(2).max(1000),
  encounterDate: z.string().datetime(),
  fileName: z.string().max(180).optional(),
  declaredMimeType: z.enum(["image/jpeg", "image/png", "application/pdf"]).optional(),
  contentBase64: z.string().optional(),
});
export type V3CreateHealthRecordInput = z.infer<typeof V3CreateHealthRecordInputSchema>;

export const V3RequestRecordCorrectionInputSchema = z.object({
  note: z.string().trim().min(3).max(500),
  requestType: z.enum(["CORRECTION", "DELETION"]),
});
export type V3RequestRecordCorrectionInput = z.infer<typeof V3RequestRecordCorrectionInputSchema>;

export const V3HealthRecordDtoSchema = z.object({
  id: MongoIdSchema,
  category: V3HealthRecordCategorySchema,
  provenance: V3HealthRecordProvenanceSchema,
  source: z.string(),
  author: z.string(),
  encounterDate: z.string(),
  revision: z.number().int().min(1),
  title: z.string(),
  summary: z.string(),
  hasAttachment: z.boolean(),
  deletionRequested: z.boolean(),
  correctionNote: z.string().nullable(),
  createdAt: z.string(),
});
export type V3HealthRecordDto = z.infer<typeof V3HealthRecordDtoSchema>;

export const V3CreateConsentGrantInputSchema = z.object({
  purpose: z.enum([
    "PHARMACIST_CONSULTATION_SHARE",
    "DOCTOR_TELEHEALTH_SHARE",
    "ABHA_RECORDS_EXCHANGE",
  ]),
  grantedToLabel: z.string().trim().min(2).max(120),
  recordIds: z.array(MongoIdSchema).max(50).optional(),
  expiresInDays: z.number().int().min(1).max(365).default(30),
});
export type V3CreateConsentGrantInput = z.infer<typeof V3CreateConsentGrantInputSchema>;

export const V3ConsentGrantDtoSchema = z.object({
  id: MongoIdSchema,
  purpose: z.enum([
    "PHARMACIST_CONSULTATION_SHARE",
    "DOCTOR_TELEHEALTH_SHARE",
    "ABHA_RECORDS_EXCHANGE",
  ]),
  grantedToLabel: z.string(),
  state: V3ConsentStateSchema,
  recordIds: z.array(MongoIdSchema),
  expiresAt: z.string(),
  revokedAt: z.string().nullable(),
  accessHistory: z.array(
    z.object({
      accessedBy: z.string(),
      accessedAt: z.string(),
      action: z.string(),
    }),
  ),
  createdAt: z.string(),
});
export type V3ConsentGrantDto = z.infer<typeof V3ConsentGrantDtoSchema>;

export const V3AbhaLinkRequestInputSchema = z.object({
  abhaAddressOrNumber: z.string().trim().min(4).max(60),
  identityConsentAccepted: z.literal(true, {
    errorMap: () => ({
      message: "Explicit consent is required to initiate ABHA identity linking.",
    }),
  }),
});
export type V3AbhaLinkRequestInput = z.infer<typeof V3AbhaLinkRequestInputSchema>;

export const V3AbhaVerifyInputSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, "Enter a 6-digit verification code"),
  /** Authorizing records exchange is kept explicitly distinct from identity linking. */
  authorizeRecordsExchange: z.boolean().default(false),
});
export type V3AbhaVerifyInput = z.infer<typeof V3AbhaVerifyInputSchema>;

export const V3AbhaLinkStatusDtoSchema = z.object({
  state: V3AbhaLinkStateSchema,
  maskedIdentifier: z.string().nullable(),
  recordsExchangeAuthorized: z.boolean(),
  providerStatus: z.enum(["disabled", "sandbox", "dev_adapter", "production"]),
  notice: z.string(),
  lastError: z.string().nullable(),
  updatedAt: z.string().nullable(),
});
export type V3AbhaLinkStatusDto = z.infer<typeof V3AbhaLinkStatusDtoSchema>;
