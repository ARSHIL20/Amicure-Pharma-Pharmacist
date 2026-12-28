import mongoose from "mongoose";
import {
  PortalError,
  sanitizeUntrustedText,
  type V3ChatMessageDto,
  type V3ChatThreadDto,
  type V3CreateChatThreadInput,
  type V3SendChatMessageInput,
} from "@amicure/shared";
import { Pharmacy } from "../../pharmacies/model";
import { User } from "../../users/model";
import { V2Order } from "../../v2/orders/models";
import {
  V3ChatMessage,
  V3ChatThread,
  V3Prescription,
  type IV3ChatMessage,
  type IV3ChatThread,
} from "./models";
import { emitV3CustomerEvent } from "./realtime";

export interface VerifiedPharmacistSummary {
  id: string;
  name: string;
  pharmacyName: string;
  verificationStatus: "VERIFIED";
  available: boolean;
}

export async function listVerifiedPharmacists(): Promise<VerifiedPharmacistSummary[]> {
  const pharmacists = await User.find({ role: "pharmacist", status: "active" })
    .select("_id name pharmacyId")
    .limit(20)
    .lean();

  if (pharmacists.length === 0) return [];

  const pharmacyIds = pharmacists
    .map((p) => p.pharmacyId)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));
  const pharmacies = await Pharmacy.find({ _id: { $in: pharmacyIds }, status: "active" })
    .select("_id name")
    .lean();
  const nameByPharmacy = new Map(pharmacies.map((ph) => [ph._id.toString(), ph.name]));

  return pharmacists.map((p) => ({
    id: p._id.toString(),
    name: p.name?.trim() || "Verified Pharmacist",
    pharmacyName:
      (p.pharmacyId ? nameByPharmacy.get(p.pharmacyId.toString()) : undefined) ??
      "Partner Verified Pharmacy",
    verificationStatus: "VERIFIED" as const,
    available: true,
  }));
}

function toThreadDto(thread: IV3ChatThread): V3ChatThreadDto {
  return {
    id: thread._id.toString(),
    topic: thread.topic,
    status: thread.status,
    pharmacistAvailable: thread.pharmacistAvailable,
    availabilityNotice: thread.availabilityNotice,
    pharmacist:
      thread.pharmacistId && thread.pharmacistName
        ? {
            id: thread.pharmacistId,
            name: thread.pharmacistName,
            pharmacyName: thread.pharmacyName ?? "Partner Verified Pharmacy",
            verificationStatus: thread.pharmacistVerified ? "VERIFIED" : "UNVERIFIED",
          }
        : null,
    sharedContext: {
      consentGranted: thread.consentGranted,
      prescriptionId: thread.sharedPrescriptionId,
      orderId: thread.sharedOrderId,
    },
    revision: thread.revision,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
  };
}

function toMessageDto(msg: IV3ChatMessage): V3ChatMessageDto {
  return {
    id: msg._id.toString(),
    threadId: msg.threadId,
    clientMessageId: msg.clientMessageId,
    senderRole: msg.senderRole,
    body: msg.body,
    attachmentPrescriptionId: msg.attachmentPrescriptionId,
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function createOrGetV3ChatThread(
  patientId: string,
  input: V3CreateChatThreadInput,
): Promise<V3ChatThreadDto> {
  if ((input.prescriptionId || input.orderId) && !input.shareContextConsent) {
    throw new PortalError(
      "FORBIDDEN",
      "Explicit consent is required before sharing a prescription or order with a pharmacist.",
    );
  }

  let targetPharmacyId: string | undefined;

  if (input.prescriptionId) {
    if (!mongoose.isValidObjectId(input.prescriptionId)) {
      throw new PortalError("NOT_FOUND", "Shared prescription was not found.");
    }
    const rx = await V3Prescription.findOne({ _id: input.prescriptionId, patientId }).select("_id");
    if (!rx) throw new PortalError("NOT_FOUND", "Shared prescription was not found.");
  }

  if (input.orderId) {
    if (!mongoose.isValidObjectId(input.orderId)) {
      throw new PortalError("NOT_FOUND", "Shared order was not found.");
    }
    const order = await V2Order.findOne({
      _id: input.orderId,
      customerId: patientId,
      portal: "customer",
    })
      .select("storeId")
      .lean();
    if (!order) throw new PortalError("NOT_FOUND", "Shared order was not found.");
    targetPharmacyId = order.storeId.toString();
  }

  const pharmacists = await listVerifiedPharmacists();
  const preferred =
    (targetPharmacyId
      ? await (async () => {
          const matchedUser = await User.findOne({
            role: "pharmacist",
            status: "active",
            pharmacyId: targetPharmacyId,
          })
            .select("_id name")
            .lean();
          if (!matchedUser) return undefined;
          const ph = await Pharmacy.findById(targetPharmacyId).select("name").lean();
          return {
            id: matchedUser._id.toString(),
            name: matchedUser.name?.trim() || "Assigned Pharmacist",
            pharmacyName: ph?.name ?? "Assigned Store Pharmacy",
            verificationStatus: "VERIFIED" as const,
            available: true,
          };
        })()
      : undefined) ?? pharmacists[0];

  const pharmacistAvailable = Boolean(preferred);
  const status = pharmacistAvailable ? "OPEN" : "UNAVAILABLE";
  const availabilityNotice = pharmacistAvailable
    ? `Connected to verified pharmacist ${preferred!.name} (${preferred!.pharmacyName}).`
    : "No verified pharmacist is currently online in the V3 chat desk (Pharmacist V3 console is pending). Your question cannot be marked accepted without an assigned pharmacist.";

  const thread = await V3ChatThread.create({
    patientId,
    topic: input.topic,
    status,
    pharmacistId: preferred?.id ?? null,
    pharmacistName: preferred?.name ?? null,
    pharmacyName: preferred?.pharmacyName ?? null,
    pharmacistVerified: Boolean(preferred),
    pharmacistAvailable,
    availabilityNotice,
    consentGranted: input.shareContextConsent,
    sharedPrescriptionId: input.shareContextConsent ? (input.prescriptionId ?? null) : null,
    sharedOrderId: input.shareContextConsent ? (input.orderId ?? null) : null,
    revision: 1,
  });

  return toThreadDto(thread);
}

export async function listV3ChatThreads(patientId: string): Promise<V3ChatThreadDto[]> {
  const rows = await V3ChatThread.find({ patientId }).sort({ updatedAt: -1 }).limit(30);
  return rows.map(toThreadDto);
}

export async function listV3ChatMessages(
  patientId: string,
  threadId: string,
  limit = 50,
): Promise<{ thread: V3ChatThreadDto; messages: V3ChatMessageDto[] }> {
  if (!mongoose.isValidObjectId(threadId)) {
    throw new PortalError("NOT_FOUND", "Chat thread not found.");
  }
  const thread = await V3ChatThread.findOne({ _id: threadId, patientId });
  if (!thread) throw new PortalError("NOT_FOUND", "Chat thread not found.");

  const safeLimit = Math.max(1, Math.min(100, limit));
  const messages = await V3ChatMessage.find({ threadId: thread._id.toString(), patientId })
    .sort({ createdAt: 1 })
    .limit(safeLimit);

  return {
    thread: toThreadDto(thread),
    messages: messages.map(toMessageDto),
  };
}

export async function sendV3ChatMessage(
  patientId: string,
  threadId: string,
  input: V3SendChatMessageInput,
): Promise<V3ChatMessageDto> {
  if (!mongoose.isValidObjectId(threadId)) {
    throw new PortalError("NOT_FOUND", "Chat thread not found.");
  }
  const thread = await V3ChatThread.findOne({ _id: threadId, patientId });
  if (!thread) throw new PortalError("NOT_FOUND", "Chat thread not found.");
  if (thread.status === "CLOSED") {
    throw new PortalError("STATE_TRANSITION_INVALID", "This chat thread is closed.");
  }

  // Idempotent retry by (threadId, clientMessageId)
  const existing = await V3ChatMessage.findOne({
    threadId: thread._id.toString(),
    clientMessageId: input.clientMessageId,
  });
  if (existing) return toMessageDto(existing);

  if (input.attachmentPrescriptionId) {
    if (!mongoose.isValidObjectId(input.attachmentPrescriptionId)) {
      throw new PortalError("NOT_FOUND", "Attached prescription not found.");
    }
    const rx = await V3Prescription.findOne({
      _id: input.attachmentPrescriptionId,
      patientId,
    }).select("_id");
    if (!rx) throw new PortalError("NOT_FOUND", "Attached prescription not found.");
  }

  const cleanBody = sanitizeUntrustedText(input.body);
  const message = await V3ChatMessage.create({
    threadId: thread._id.toString(),
    patientId,
    clientMessageId: input.clientMessageId,
    senderRole: "customer",
    body: cleanBody,
    attachmentPrescriptionId: input.attachmentPrescriptionId ?? null,
  });

  thread.revision += 1;
  await thread.save();

  const dto = toMessageDto(message);
  emitV3CustomerEvent({
    patientId,
    event: "chat.message.created",
    entityId: thread._id.toString(),
    revision: thread.revision,
    data: {
      messageId: dto.id,
      senderRole: dto.senderRole,
      createdAt: dto.createdAt,
    },
  });

  return dto;
}
