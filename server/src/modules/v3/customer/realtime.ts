import { randomUUID } from "node:crypto";
import {
  V3RealtimeEnvelopeSchema,
  SOCKET_NAMESPACE_BY_PORTAL,
  type V3RealtimeEnvelope,
  type V3RealtimeEventName,
} from "@amicure/shared";
import { getRealtimeServer } from "../../../realtime/server";

/**
 * V3 Canonical Event Emitter (`/customer` namespace).
 *
 * Every V3 socket event uses `{ eventId, schemaVersion: 3, entityId, revision, occurredAt, data }`
 * and targets only the authenticated patient's private room (`patient:<patientId>`).
 */

export const v3PatientRoom = (patientId: string): string => `patient:${patientId}`;

export function buildV3RealtimeEnvelope(input: {
  event: V3RealtimeEventName;
  entityId: string;
  revision: number;
  data: unknown;
}): V3RealtimeEnvelope {
  return V3RealtimeEnvelopeSchema.parse({
    eventId: randomUUID(),
    schemaVersion: 3,
    event: input.event,
    entityId: input.entityId,
    revision: input.revision,
    occurredAt: new Date().toISOString(),
    data: input.data,
  });
}

export function emitV3CustomerEvent(input: {
  patientId: string;
  event: V3RealtimeEventName;
  entityId: string;
  revision: number;
  data: unknown;
}): V3RealtimeEnvelope {
  const envelope = buildV3RealtimeEnvelope({
    event: input.event,
    entityId: input.entityId,
    revision: input.revision,
    data: input.data,
  });
  const io = getRealtimeServer();
  if (io) {
    io.of(SOCKET_NAMESPACE_BY_PORTAL.customer)
      .to(v3PatientRoom(input.patientId))
      .emit(envelope.event, envelope);
  }
  return envelope;
}
