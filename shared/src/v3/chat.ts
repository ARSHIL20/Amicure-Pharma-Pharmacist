import { z } from "zod";
import { MongoIdSchema } from "../v2/base";

/**
 * V3 Verified Pharmacist 1-to-1 Chat Contract.
 *
 * Scoped strictly to authenticated patient + assigned verified pharmacist. Riders and
 * delivery-status chats are completely excluded from clinical chat threads.
 */

export const V3ChatThreadStatusSchema = z.enum(["OPEN", "UNAVAILABLE", "CLOSED"]);
export type V3ChatThreadStatus = z.infer<typeof V3ChatThreadStatusSchema>;

export const V3CreateChatThreadInputSchema = z.object({
  topic: z.enum(["general_medicine", "prescription", "order"]),
  shareContextConsent: z.boolean().default(false),
  prescriptionId: MongoIdSchema.optional(),
  orderId: MongoIdSchema.optional(),
});
export type V3CreateChatThreadInput = z.infer<typeof V3CreateChatThreadInputSchema>;

export const V3SendChatMessageInputSchema = z.object({
  body: z.string().trim().min(1).max(2000),
  clientMessageId: z.string().trim().min(8).max(100),
  attachmentPrescriptionId: MongoIdSchema.optional(),
});
export type V3SendChatMessageInput = z.infer<typeof V3SendChatMessageInputSchema>;

export const V3ChatMessageDtoSchema = z.object({
  id: MongoIdSchema,
  threadId: MongoIdSchema,
  clientMessageId: z.string(),
  senderRole: z.enum(["customer", "pharmacist", "system"]),
  body: z.string(),
  attachmentPrescriptionId: MongoIdSchema.nullable(),
  createdAt: z.string(),
});
export type V3ChatMessageDto = z.infer<typeof V3ChatMessageDtoSchema>;

export const V3ChatThreadDtoSchema = z.object({
  id: MongoIdSchema,
  topic: z.enum(["general_medicine", "prescription", "order"]),
  status: V3ChatThreadStatusSchema,
  pharmacistAvailable: z.boolean(),
  availabilityNotice: z.string(),
  pharmacist: z
    .object({
      id: MongoIdSchema,
      name: z.string(),
      pharmacyName: z.string(),
      verificationStatus: z.enum(["VERIFIED", "UNVERIFIED"]),
    })
    .nullable(),
  sharedContext: z.object({
    consentGranted: z.boolean(),
    prescriptionId: MongoIdSchema.nullable(),
    orderId: MongoIdSchema.nullable(),
  }),
  revision: z.number().int().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type V3ChatThreadDto = z.infer<typeof V3ChatThreadDtoSchema>;
