import { z } from "zod";
import { MongoIdSchema } from "../v2/base";

export const V4_EMERGENCY_NUMBER = "112" as const;

export const V4ResponderStatusSchema = z.enum([
  "NOT_REQUESTED",
  "REQUESTED",
  "ACKNOWLEDGED",
  "EN_ROUTE",
  "ARRIVED",
  "CLOSED",
  "FAILED",
]);
export type V4ResponderStatus = z.infer<typeof V4ResponderStatusSchema>;

export const V4TriageAnswerChoiceSchema = z.enum(["YES", "NO", "UNSURE", "SKIPPED"]);
export type V4TriageAnswerChoice = z.infer<typeof V4TriageAnswerChoiceSchema>;

export const V4PassportFieldSourceSchema = z.enum(["PATIENT_ENTERED", "VERIFIED_RECORD"]);
export type V4PassportFieldSource = z.infer<typeof V4PassportFieldSourceSchema>;

export const V4PassportEntrySchema = z.object({
  label: z.string().trim().min(1).max(160),
  source: V4PassportFieldSourceSchema.default("PATIENT_ENTERED"),
  updatedAt: z.string(),
  unknown: z.boolean().default(false),
});
export type V4PassportEntry = z.infer<typeof V4PassportEntrySchema>;

export const V4FamilyContactSchema = z.object({
  contactId: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  relation: z.string().trim().min(1).max(40),
  maskedPhone: z.string().trim().min(4).max(20),
});
export type V4FamilyContact = z.infer<typeof V4FamilyContactSchema>;

export const V4EmergencyPassportInputSchema = z.object({
  bloodGroup: z.object({
    value: z.string().trim().max(16),
    source: V4PassportFieldSourceSchema.default("PATIENT_ENTERED"),
    unknown: z.boolean().default(false),
  }),
  allergies: z.array(V4PassportEntrySchema).max(25),
  currentMedicines: z.array(V4PassportEntrySchema).max(25),
  familyContacts: z.array(V4FamilyContactSchema).max(5).default([]),
});
export type V4EmergencyPassportInput = z.infer<typeof V4EmergencyPassportInputSchema>;

export const V4EmergencyPassportDtoSchema = V4EmergencyPassportInputSchema.extend({
  updatedAt: z.string(),
});
export type V4EmergencyPassportDto = z.infer<typeof V4EmergencyPassportDtoSchema>;

export const V4SosCreateInputSchema = z.object({
  zonePinCode: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code"),
  manualAddress: z.string().trim().min(4).max(300),
  landmark: z.string().trim().max(160).optional(),
  gpsCoords: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
  triage: z
    .object({
      whatHappened: z.string().trim().max(300).default(""),
      isResponsive: V4TriageAnswerChoiceSchema.default("SKIPPED"),
      breathingNormally: V4TriageAnswerChoiceSchema.default("SKIPPED"),
    })
    .default({ whatHappened: "", isResponsive: "SKIPPED", breathingNormally: "SKIPPED" }),
  shareLocationConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Explicit location-share confirmation is required." }),
  }),
  sharePassportFields: z.array(z.enum(["bloodGroup", "allergies", "currentMedicines"])).default([]),
  passportExpiresInMinutes: z.number().int().min(15).max(480).default(120),
  selectedFamilyContactIds: z.array(z.string()).max(5).default([]),
  familyLocationConsent: z.boolean().default(false),
});
export type V4SosCreateInput = z.infer<typeof V4SosCreateInputSchema>;

export const V4SosFamilyAlertDtoSchema = z.object({
  contactId: z.string(),
  contactName: z.string(),
  status: z.enum(["SENT", "FAILED", "UNAVAILABLE"]),
  includedLocation: z.boolean(),
  passportAttached: z.literal(false),
  detail: z.string(),
});

export const V4SosIncidentDtoSchema = z.object({
  id: MongoIdSchema,
  revision: z.number().int().min(1),
  zonePinCode: z.string(),
  manualAddress: z.string(),
  landmark: z.string().nullable(),
  triage: z.object({
    whatHappened: z.string(),
    isResponsive: V4TriageAnswerChoiceSchema,
    breathingNormally: V4TriageAnswerChoiceSchema,
    aiStructuredNote: z.string().nullable(),
  }),
  responderSummary: z.string(),
  ambulanceStatus: V4ResponderStatusSchema,
  doctorStatus: V4ResponderStatusSchema,
  partnerConfirmed: z.boolean(),
  ambulanceDetail: z.string().nullable(),
  doctorDetail: z.string().nullable(),
  familyAlerts: z.array(V4SosFamilyAlertDtoSchema),
  passportConsent: z
    .object({
      consentId: MongoIdSchema,
      state: z.enum(["ACTIVE", "REVOKED", "EXPIRED"]),
      sharedFields: z.array(z.string()),
      expiresAt: z.string(),
    })
    .nullable(),
  cancelRequested: z.boolean(),
  cancelNotice: z.string().nullable(),
  lastVerifiedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type V4SosIncidentDto = z.infer<typeof V4SosIncidentDtoSchema>;
