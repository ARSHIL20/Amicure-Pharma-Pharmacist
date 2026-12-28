import { z } from "zod";
import { MongoIdSchema } from "../v2/base";
import { V3LaunchLanguageSchema } from "./flags";
import { V3PrescriptionReviewStatusSchema } from "./prescriptions";

/**
 * V3 Video Consultation & Doctor E-Prescription Receipt Contract.
 *
 * Canonical states: REQUESTED | CONFIRMED | IN_PROGRESS | COMPLETED | CANCELLED | FAILED | NO_SHOW.
 * Recording defaults to false. Short-lived session tokens are server-issued per appointment;
 * provider certificates never enter browser bundles. Issued e-prescriptions route into
 * pharmacist review — doctor issuance does not bypass the dispensing verification gate.
 */

export const V3ConsultationStatusSchema = z.enum([
  "REQUESTED",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "FAILED",
  "NO_SHOW",
]);
export type V3ConsultationStatus = z.infer<typeof V3ConsultationStatusSchema>;

export const V3DoctorVerificationStatusSchema = z.enum(["VERIFIED", "PENDING", "UNVERIFIED"]);
export type V3DoctorVerificationStatus = z.infer<typeof V3DoctorVerificationStatusSchema>;

export const V3DoctorProfileDtoSchema = z.object({
  id: MongoIdSchema,
  name: z.string(),
  registrationNumber: z.string(),
  specialty: z.string(),
  languages: z.array(V3LaunchLanguageSchema),
  verificationStatus: V3DoctorVerificationStatusSchema,
  feePaise: z.number().int().nonnegative(),
  available: z.boolean(),
  availableSlots: z.array(z.string()),
  providerName: z.string(),
});
export type V3DoctorProfileDto = z.infer<typeof V3DoctorProfileDtoSchema>;

export const V3BookConsultationInputSchema = z.object({
  doctorId: MongoIdSchema,
  slotStart: z.string().datetime(),
  locale: V3LaunchLanguageSchema.default("en"),
  chiefConcern: z.string().trim().min(3).max(500),
  consentAccepted: z.literal(true, {
    errorMap: () => ({
      message: "Consultation telehealth consent is required before booking.",
    }),
  }),
});
export type V3BookConsultationInput = z.infer<typeof V3BookConsultationInputSchema>;

export const V3ConsultationDtoSchema = z.object({
  id: MongoIdSchema,
  doctorId: MongoIdSchema,
  doctorName: z.string(),
  doctorRegistrationNumber: z.string(),
  doctorVerificationStatus: V3DoctorVerificationStatusSchema,
  specialty: z.string(),
  locale: V3LaunchLanguageSchema,
  slotStart: z.string(),
  feePaise: z.number().int().nonnegative(),
  paymentRequired: z.boolean(),
  paymentStatus: z.enum(["NOT_REQUIRED", "PENDING", "PAID", "REFUNDED"]),
  status: V3ConsultationStatusSchema,
  recordingEnabled: z.literal(false),
  linkedEPrescriptionId: MongoIdSchema.nullable(),
  revision: z.number().int().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type V3ConsultationDto = z.infer<typeof V3ConsultationDtoSchema>;

export const V3ConsultationJoinDtoSchema = z.object({
  consultationId: MongoIdSchema,
  providerAvailable: z.boolean(),
  providerName: z.string(),
  channelName: z.string().nullable(),
  sessionToken: z.string().nullable(),
  expiresAt: z.string(),
  recordingEnabled: z.literal(false),
  notice: z.string(),
});
export type V3ConsultationJoinDto = z.infer<typeof V3ConsultationJoinDtoSchema>;

export const V3DoctorEPrescriptionItemSchema = z.object({
  medicineId: MongoIdSchema.nullable(),
  name: z.string(),
  strength: z.string().nullable(),
  dosageForm: z.string().nullable(),
  instructions: z.string(),
  quantity: z.number().int().min(1),
});

export const V3DoctorEPrescriptionDtoSchema = z.object({
  id: MongoIdSchema,
  consultationId: MongoIdSchema,
  issuerDoctorId: MongoIdSchema,
  issuerName: z.string(),
  registrationNumber: z.string(),
  providerReference: z.string(),
  provenanceLabel: z.string(),
  issuedAt: z.string(),
  linkedV3PrescriptionId: MongoIdSchema,
  pharmacistReviewStatus: V3PrescriptionReviewStatusSchema,
  items: z.array(V3DoctorEPrescriptionItemSchema),
  authorizedDownloadPath: z.string(),
});
export type V3DoctorEPrescriptionDto = z.infer<typeof V3DoctorEPrescriptionDtoSchema>;
