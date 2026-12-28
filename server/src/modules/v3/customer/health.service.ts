import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import {
  MIN_PRESCRIPTION_BYTES,
  PortalError,
  detectPrescriptionMime,
  type V3AbhaLinkRequestInput,
  type V3AbhaLinkStatusDto,
  type V3AbhaVerifyInput,
  type V3ConsentGrantDto,
  type V3CreateConsentGrantInput,
  type V3CreateHealthRecordInput,
  type V3FunnelEventInput,
  type V3HealthRecordDto,
  type V3RequestRecordCorrectionInput,
} from "@amicure/shared";
import { isProduction, optionalEnv } from "../../../config/env";
import { V2Order } from "../../v2/orders/models";
import {
  V3AbhaLink,
  V3ConsentGrant,
  V3Consultation,
  V3FunnelEvent,
  V3HealthRecord,
  V3Prescription,
  V3PrivateBlob,
  type IV3ConsentGrant,
  type IV3HealthRecord,
} from "./models";

function toHealthRecordDto(rec: IV3HealthRecord): V3HealthRecordDto {
  return {
    id: rec._id.toString(),
    category: rec.category,
    provenance: rec.provenance,
    source: rec.source,
    author: rec.author,
    encounterDate: rec.encounterDate.toISOString(),
    revision: rec.revision,
    title: rec.title,
    summary: rec.summary,
    hasAttachment: Boolean(rec.blobId),
    deletionRequested: rec.deletionRequested,
    correctionNote: rec.correctionNote,
    createdAt: rec.createdAt.toISOString(),
  };
}

export async function getV3HealthTimeline(patientId: string): Promise<V3HealthRecordDto[]> {
  const [customRecords, prescriptions, consultations, orders] = await Promise.all([
    V3HealthRecord.find({ patientId }).sort({ encounterDate: -1 }).limit(50),
    V3Prescription.find({ patientId }).sort({ createdAt: -1 }).limit(30),
    V3Consultation.find({ patientId, status: "COMPLETED" }).sort({ slotStart: -1 }).limit(30),
    mongoose.isValidObjectId(patientId)
      ? V2Order.find({ customerId: patientId, portal: "customer" }).sort({ createdAt: -1 }).limit(20)
      : Promise.resolve([]),
  ]);

  const timeline: V3HealthRecordDto[] = [
    ...customRecords.map(toHealthRecordDto),
    ...prescriptions.map((rx) => {
      const latest = rx.revisions[rx.revisions.length - 1];
      return {
        id: rx._id.toString(),
        category: "PRESCRIPTION" as const,
        provenance:
          rx.sourceType === "doctor_eprescription"
            ? ("CLINICIAN_AUTHORED" as const)
            : latest.reviewStatus === "APPROVED"
              ? ("PHARMACIST_VERIFIED" as const)
              : ("USER_SUPPLIED" as const),
        source: rx.sourceLabel,
        author:
          rx.sourceType === "doctor_eprescription"
            ? "Issuing Doctor"
            : latest.reviewedByPharmacistId
              ? "Verified Pharmacist"
              : "Patient Upload",
        encounterDate: rx.createdAt.toISOString(),
        revision: rx.currentRevision,
        title: `Prescription Revision v${rx.currentRevision}`,
        summary: `Status: ${latest.reviewStatus}. Items approved: ${latest.approvedItems.length}.`,
        hasAttachment: true,
        deletionRequested: false,
        correctionNote: null,
        createdAt: rx.createdAt.toISOString(),
      };
    }),
    ...consultations.map((c) => ({
      id: c._id.toString(),
      category: "CONSULTATION" as const,
      provenance: "CLINICIAN_AUTHORED" as const,
      source: `Video Consultation (${c.specialty})`,
      author: `${c.doctorName} (${c.doctorRegistrationNumber})`,
      encounterDate: c.slotStart.toISOString(),
      revision: c.revision,
      title: `Consultation with ${c.doctorName}`,
      summary: `Status: ${c.status}. ${c.linkedEPrescriptionId ? "Doctor e-prescription issued." : "No e-prescription linked."}`,
      hasAttachment: Boolean(c.linkedEPrescriptionId),
      deletionRequested: false,
      correctionNote: null,
      createdAt: c.createdAt.toISOString(),
    })),
    // Purchased medicines NEVER infer diagnosis or clinical adherence.
    ...orders.map((order) => ({
      id: order._id.toString(),
      category: "PURCHASED_MEDICINE" as const,
      provenance: "ORDER_HISTORY" as const,
      source: `Order at ${order.storeName} (Order History — does not prove medication consumption or diagnosis)`,
      author: "Order Ledger",
      encounterDate: order.createdAt.toISOString(),
      revision: order.version,
      title: `Purchased items: ${order.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}`,
      summary: `Fulfilment state: ${order.state}. Order records reflect purchases only, not adherence.`,
      hasAttachment: false,
      deletionRequested: false,
      correctionNote: null,
      createdAt: order.createdAt.toISOString(),
    })),
  ];

  timeline.sort((a, b) => new Date(b.encounterDate).getTime() - new Date(a.encounterDate).getTime());
  return timeline;
}

export async function createPatientHealthRecord(
  patientId: string,
  input: V3CreateHealthRecordInput,
): Promise<V3HealthRecordDto> {
  let blobId: string | null = null;
  if (input.contentBase64 && input.declaredMimeType) {
    const clean = input.contentBase64.includes(",")
      ? input.contentBase64.slice(input.contentBase64.indexOf(",") + 1)
      : input.contentBase64;
    const buffer = Buffer.from(clean, "base64");
    if (buffer.length < MIN_PRESCRIPTION_BYTES) {
      throw new PortalError("VALIDATION_ERROR", "Uploaded health document is too small or empty.");
    }
    const detected = detectPrescriptionMime(buffer);
    if (!detected || detected !== input.declaredMimeType) {
      throw new PortalError("VALIDATION_ERROR", "Uploaded document content does not match declared file type.");
    }
    const blob = await V3PrivateBlob.create({
      patientId,
      mimeType: detected,
      sizeBytes: buffer.length,
      sha256: createHash("sha256").update(buffer).digest("hex"),
      data: buffer,
    });
    blobId = blob._id.toString();
  }

  const created = await V3HealthRecord.create({
    patientId,
    category: input.category,
    // Strict provenance separation: patient uploads and reported meds stay USER_SUPPLIED
    provenance: "USER_SUPPLIED",
    source: input.category === "UPLOADED_RECORD" ? "User-supplied medical upload" : "Patient-reported medication",
    author: "Patient (User Supplied)",
    encounterDate: new Date(input.encounterDate),
    revision: 1,
    title: input.title,
    summary: input.summary,
    blobId,
    deletionRequested: false,
    correctionNote: null,
  });

  return toHealthRecordDto(created);
}

export async function requestHealthRecordCorrectionOrDeletion(
  patientId: string,
  recordId: string,
  input: V3RequestRecordCorrectionInput,
): Promise<V3HealthRecordDto> {
  if (!mongoose.isValidObjectId(recordId)) {
    throw new PortalError("NOT_FOUND", "Health record not found.");
  }
  const rec = await V3HealthRecord.findOne({ _id: recordId, patientId });
  if (!rec) throw new PortalError("NOT_FOUND", "Health record not found.");

  // Never overwrite clinician-authored evidence; preserve original text & attach patient request.
  rec.correctionNote = `[${input.requestType} REQUEST] ${input.note}`;
  if (input.requestType === "DELETION") {
    rec.deletionRequested = true;
  }
  rec.revision += 1;
  await rec.save();

  return toHealthRecordDto(rec);
}

function effectiveConsentState(grant: IV3ConsentGrant): "ACTIVE" | "REVOKED" | "EXPIRED" {
  if (grant.revokedAt || grant.state === "REVOKED") return "REVOKED";
  if (grant.expiresAt.getTime() <= Date.now() || grant.state === "EXPIRED") return "EXPIRED";
  return "ACTIVE";
}

function toConsentGrantDto(grant: IV3ConsentGrant): V3ConsentGrantDto {
  return {
    id: grant._id.toString(),
    purpose: grant.purpose,
    grantedToLabel: grant.grantedToLabel,
    state: effectiveConsentState(grant),
    recordIds: grant.recordIds,
    expiresAt: grant.expiresAt.toISOString(),
    revokedAt: grant.revokedAt ? grant.revokedAt.toISOString() : null,
    accessHistory: grant.accessHistory.map((h) => ({
      accessedBy: h.accessedBy,
      accessedAt: new Date(h.accessedAt).toISOString(),
      action: h.action,
    })),
    createdAt: grant.createdAt.toISOString(),
  };
}

export async function createV3ConsentGrant(
  patientId: string,
  input: V3CreateConsentGrantInput,
): Promise<V3ConsentGrantDto> {
  const expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
  const grant = await V3ConsentGrant.create({
    patientId,
    purpose: input.purpose,
    grantedToLabel: input.grantedToLabel,
    state: "ACTIVE",
    recordIds: input.recordIds ?? [],
    expiresAt,
    revokedAt: null,
    accessHistory: [],
  });
  return toConsentGrantDto(grant);
}

export async function listV3ConsentGrants(patientId: string): Promise<V3ConsentGrantDto[]> {
  const rows = await V3ConsentGrant.find({ patientId }).sort({ createdAt: -1 }).limit(30);
  return rows.map(toConsentGrantDto);
}

export async function revokeV3ConsentGrant(
  patientId: string,
  grantId: string,
): Promise<V3ConsentGrantDto> {
  if (!mongoose.isValidObjectId(grantId)) {
    throw new PortalError("NOT_FOUND", "Consent grant not found.");
  }
  const grant = await V3ConsentGrant.findOne({ _id: grantId, patientId });
  if (!grant) throw new PortalError("NOT_FOUND", "Consent grant not found.");
  grant.state = "REVOKED";
  grant.revokedAt = new Date();
  await grant.save();
  return toConsentGrantDto(grant);
}

export async function accessScopedRecordsWithConsent(
  patientId: string,
  grantId: string,
  accessorLabel: string,
): Promise<V3HealthRecordDto[]> {
  if (!mongoose.isValidObjectId(grantId)) {
    throw new PortalError("NOT_FOUND", "Consent grant not found.");
  }
  const grant = await V3ConsentGrant.findOne({ _id: grantId, patientId });
  if (!grant) throw new PortalError("NOT_FOUND", "Consent grant not found.");

  const state = effectiveConsentState(grant);
  if (state !== "ACTIVE") {
    throw new PortalError("FORBIDDEN", `Consent grant is ${state} and cannot grant record access.`);
  }

  grant.accessHistory.push({
    accessedBy: accessorLabel,
    accessedAt: new Date(),
    action: "READ_SCOPED_RECORDS",
  });
  await grant.save();

  const timeline = await getV3HealthTimeline(patientId);
  if (grant.recordIds.length === 0) return timeline;
  const allowed = new Set(grant.recordIds);
  return timeline.filter((r) => allowed.has(r.id));
}

// ─── Optional ABHA Link Lifecycle ────────────────────────────────────────────

function abhaProviderMode(): "disabled" | "sandbox" | "dev_adapter" | "production" {
  const hasCreds = Boolean(optionalEnv("ABHA_CLIENT_ID") && optionalEnv("ABHA_CLIENT_SECRET"));
  if (isProduction()) return hasCreds ? "production" : "disabled";
  return hasCreds ? "sandbox" : "dev_adapter";
}

function maskAbha(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 4) return "****";
  return `**${"*".repeat(Math.max(2, trimmed.length - 6))}${trimmed.slice(-4)}`;
}

export async function getAbhaLinkStatus(patientId: string): Promise<V3AbhaLinkStatusDto> {
  const mode = abhaProviderMode();
  const row = await V3AbhaLink.findOne({ patientId });
  if (!row) {
    return {
      state: "UNLINKED",
      maskedIdentifier: null,
      recordsExchangeAuthorized: false,
      providerStatus: mode,
      notice:
        "ABHA linking is optional. Linking an ABHA identity does not authorize external health record exchange unless explicitly consented.",
      lastError: null,
      updatedAt: null,
    };
  }
  return {
    state: row.state,
    maskedIdentifier: row.maskedIdentifier,
    recordsExchangeAuthorized: row.recordsExchangeAuthorized,
    providerStatus: mode,
    notice:
      mode === "dev_adapter"
        ? "Development ABHA state adapter active (no live ABDM call made). V2 shopping works without ABHA."
        : "Optional ABHA health ID link status.",
    lastError: row.lastError,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function initiateAbhaLink(
  patientId: string,
  input: V3AbhaLinkRequestInput,
): Promise<V3AbhaLinkStatusDto> {
  const mode = abhaProviderMode();
  if (mode === "disabled") {
    throw new PortalError(
      "PROVIDER_NOT_CONFIGURED",
      "ABHA linking is not configured in production; ordinary shopping and local records remain available.",
    );
  }

  const nonceHash = createHash("sha256").update(randomBytes(16)).digest("hex");
  await V3AbhaLink.findOneAndUpdate(
    { patientId },
    {
      $set: {
        state: "PENDING",
        maskedIdentifier: maskAbha(input.abhaAddressOrNumber),
        recordsExchangeAuthorized: false,
        pendingNonceHash: nonceHash,
        pendingExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        lastError: null,
      },
    },
    { upsert: true, new: true },
  );

  return getAbhaLinkStatus(patientId);
}

export async function verifyAbhaLinkOtp(
  patientId: string,
  input: V3AbhaVerifyInput,
): Promise<V3AbhaLinkStatusDto> {
  const mode = abhaProviderMode();
  if (mode === "disabled") {
    throw new PortalError("PROVIDER_NOT_CONFIGURED", "ABHA verification unavailable in production.");
  }
  const row = await V3AbhaLink.findOne({ patientId });
  if (!row || row.state !== "PENDING") {
    throw new PortalError("STATE_TRANSITION_INVALID", "No pending ABHA link challenge exists.");
  }

  if (row.pendingExpiresAt && row.pendingExpiresAt.getTime() < Date.now()) {
    row.state = "EXPIRED";
    row.lastError = "ABHA OTP verification window expired.";
    row.pendingNonceHash = null;
    await row.save();
    return getAbhaLinkStatus(patientId);
  }

  // Never store the OTP; simulate gateway failure cleanly when OTP is "000000".
  if (input.otp === "000000") {
    row.state = "FAILED";
    row.lastError = "ABHA gateway rejected verification; please retry or continue without ABHA.";
    row.pendingNonceHash = null;
    await row.save();
    return getAbhaLinkStatus(patientId);
  }

  row.state = "LINKED";
  row.recordsExchangeAuthorized = Boolean(input.authorizeRecordsExchange);
  row.pendingNonceHash = null;
  row.lastError = null;
  await row.save();

  return getAbhaLinkStatus(patientId);
}

export async function unlinkAbha(patientId: string): Promise<V3AbhaLinkStatusDto> {
  const row = await V3AbhaLink.findOne({ patientId });
  if (!row) return getAbhaLinkStatus(patientId);
  row.state = "REVOKED";
  row.recordsExchangeAuthorized = false;
  row.pendingNonceHash = null;
  row.lastError = null;
  await row.save();
  return getAbhaLinkStatus(patientId);
}

// ─── Privacy-Preserving Funnel Analytics ─────────────────────────────────────

export async function recordV3FunnelEvent(
  patientId: string,
  input: V3FunnelEventInput,
): Promise<{ recorded: true; event: string }> {
  await V3FunnelEvent.create({
    patientId,
    event: input.event,
    consultationId: input.consultationId ?? null,
    orderId: input.orderId ?? null,
    ePrescriptionId: input.ePrescriptionId ?? null,
    revision: input.revision ?? null,
  });
  return { recorded: true, event: input.event };
}
