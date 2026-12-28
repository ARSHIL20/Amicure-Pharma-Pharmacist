import { z } from "zod";
import { MongoIdSchema } from "../v2/base";
import {
  ALLOWED_PRESCRIPTION_MIME_TYPES,
  PrescriptionRejectionReasonSchema,
} from "../v2/prescription";

/**
 * V3 Prescription Revision, OCR Job & Review Gate Contract.
 *
 * Canonical states:
 * - OCR: QUEUED | PROCESSING | SUCCEEDED | FAILED
 * - Review: PENDING_REVIEW | NEEDS_CLARIFICATION | APPROVED | REJECTED
 *
 * Critical clinical invariant: OCR SUCCEEDED never approves a prescription. Creating a new
 * revision automatically invalidates prior approvals, and only verified pharmacists can
 * approve prescription-required medicines before fulfilment/dispatch.
 */

export const V3OcrJobStatusSchema = z.enum(["QUEUED", "PROCESSING", "SUCCEEDED", "FAILED"]);
export type V3OcrJobStatus = z.infer<typeof V3OcrJobStatusSchema>;

export const V3PrescriptionReviewStatusSchema = z.enum([
  "PENDING_REVIEW",
  "NEEDS_CLARIFICATION",
  "APPROVED",
  "REJECTED",
]);
export type V3PrescriptionReviewStatus = z.infer<typeof V3PrescriptionReviewStatusSchema>;

export const V3OcrCandidateSchema = z.object({
  candidateId: z.string().min(1),
  rawText: z.string().min(1),
  matchedMedicineId: MongoIdSchema.nullable(),
  matchedName: z.string().nullable(),
  strength: z.string().nullable(),
  dosageForm: z.string().nullable(),
  unit: z.string().nullable(),
  quantity: z.number().int().positive().nullable(),
  confidence: z.number().min(0).max(1),
  lowConfidence: z.boolean(),
  unmatched: z.boolean(),
  customerClarification: z.string().max(400).nullable(),
});
export type V3OcrCandidate = z.infer<typeof V3OcrCandidateSchema>;

export const V3ApprovedRxItemSchema = z.object({
  medicineId: MongoIdSchema,
  name: z.string(),
  strength: z.string().nullable(),
  dosageForm: z.string().nullable(),
  unit: z.string().nullable(),
  approvedQuantity: z.number().int().min(1),
  rxRequired: z.boolean(),
});
export type V3ApprovedRxItem = z.infer<typeof V3ApprovedRxItemSchema>;

export const V3PrescriptionUploadInputSchema = z.object({
  fileName: z.string().min(1).max(180),
  declaredMimeType: z.enum(ALLOWED_PRESCRIPTION_MIME_TYPES),
  contentBase64: z.string().min(1),
  purpose: z.string().min(4).max(300),
  rotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  orderId: MongoIdSchema.optional(),
  /** Provide an existing V3 prescription ID to create a new immutable revision. */
  parentPrescriptionId: MongoIdSchema.optional(),
  /** Test/dev-only hint for exercising OCR confidence/unreadable branches without external OCR. */
  ocrHintText: z.string().max(1500).optional(),
});
export type V3PrescriptionUploadInput = z.infer<typeof V3PrescriptionUploadInputSchema>;

export const V3ClarifyCandidateInputSchema = z.object({
  clarificationNote: z.string().trim().min(2).max(400),
});
export type V3ClarifyCandidateInput = z.infer<typeof V3ClarifyCandidateInputSchema>;

export const V3ApprovedCartItemPickSchema = z.object({
  medicineId: MongoIdSchema,
  quantity: z.number().int().min(1).max(50),
});

export const V3SelectApprovedToCartInputSchema = z.object({
  storeId: MongoIdSchema,
  items: z.array(V3ApprovedCartItemPickSchema).min(1).max(50),
});
export type V3SelectApprovedToCartInput = z.infer<typeof V3SelectApprovedToCartInputSchema>;

export const V3OcrJobDtoSchema = z.object({
  jobId: MongoIdSchema,
  prescriptionId: MongoIdSchema,
  revision: z.number().int().min(1),
  status: V3OcrJobStatusSchema,
  failureReason: z.string().nullable(),
  updatedAt: z.string(),
});
export type V3OcrJobDto = z.infer<typeof V3OcrJobDtoSchema>;

export const V3PrescriptionRevisionDtoSchema = z.object({
  revision: z.number().int().min(1),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  rotationDeg: z.number().int(),
  purpose: z.string(),
  reviewerScopeNotice: z.string(),
  uploadedAt: z.string(),
  ocrStatus: V3OcrJobStatusSchema,
  reviewStatus: V3PrescriptionReviewStatusSchema,
  verificationNotice: z.string(),
  clarificationRequest: z.string().nullable(),
  rejectionReason: PrescriptionRejectionReasonSchema.nullable(),
  rejectionNote: z.string().nullable(),
  invalidatedPreviousApproval: z.boolean(),
  candidates: z.array(V3OcrCandidateSchema),
  approvedItems: z.array(V3ApprovedRxItemSchema),
  reviewedByPharmacistId: MongoIdSchema.nullable(),
  reviewedAt: z.string().nullable(),
});
export type V3PrescriptionRevisionDto = z.infer<typeof V3PrescriptionRevisionDtoSchema>;

export const V3PrescriptionSummaryDtoSchema = z.object({
  id: MongoIdSchema,
  orderId: MongoIdSchema.nullable(),
  sourceType: z.enum(["patient_upload", "doctor_eprescription"]),
  sourceLabel: z.string(),
  currentRevision: z.number().int().min(1),
  ocrStatus: V3OcrJobStatusSchema,
  reviewStatus: V3PrescriptionReviewStatusSchema,
  approvalInvalidated: z.boolean(),
  verificationNotice: z.string(),
  latestRevision: V3PrescriptionRevisionDtoSchema,
  revisions: z.array(V3PrescriptionRevisionDtoSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type V3PrescriptionSummaryDto = z.infer<typeof V3PrescriptionSummaryDtoSchema>;
