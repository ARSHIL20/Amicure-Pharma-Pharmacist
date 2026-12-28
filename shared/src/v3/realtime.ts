import { z } from "zod";
import { MongoIdSchema } from "../v2/base";

/**
 * V3 Canonical Realtime Event & Privacy-Preserving Conversion Analytics Contracts.
 */

export const V3RealtimeEventNameSchema = z.enum([
  "prescription.ocr.updated",
  "prescription.review.updated",
  "chat.message.created",
  "handoff.updated",
  "consultation.updated",
  "fulfilment.readiness.updated",
]);
export type V3RealtimeEventName = z.infer<typeof V3RealtimeEventNameSchema>;

export const V3RealtimeEnvelopeSchema = z.object({
  eventId: z.string().min(1),
  schemaVersion: z.literal(3),
  event: V3RealtimeEventNameSchema,
  entityId: z.string().min(1),
  revision: z.number().int().nonnegative(),
  occurredAt: z.string(),
  data: z.unknown(),
});
export type V3RealtimeEnvelope = z.infer<typeof V3RealtimeEnvelopeSchema>;

export const V3FunnelEventNameSchema = z.enum([
  "consultation_booked",
  "consultation_completed",
  "e_prescription_received",
  "linked_order_created",
  "linked_order_completed",
]);
export type V3FunnelEventName = z.infer<typeof V3FunnelEventNameSchema>;

export const V3FunnelEventInputSchema = z
  .object({
    event: V3FunnelEventNameSchema,
    consultationId: MongoIdSchema.optional(),
    orderId: MongoIdSchema.optional(),
    ePrescriptionId: MongoIdSchema.optional(),
    revision: z.number().int().nonnegative().optional(),
  })
  .strict();
export type V3FunnelEventInput = z.infer<typeof V3FunnelEventInputSchema>;
