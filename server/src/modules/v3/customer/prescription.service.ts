import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import {
  ALLOWED_PRESCRIPTION_MIME_TYPES,
  MAX_PRESCRIPTION_BYTES,
  MIN_PRESCRIPTION_BYTES,
  PRESCRIPTION_SIGNED_URL_TTL_SECONDS,
  PortalError,
  detectPrescriptionMime,
  type AllowedPrescriptionMimeType,
  type CartValidateResponseDto,
  type PrescriptionRejectionReason,
  type V3ClarifyCandidateInput,
  type V3OcrJobDto,
  type V3PrescriptionReviewStatus,
  type V3PrescriptionSummaryDto,
  type V3PrescriptionUploadInput,
  type V3SelectApprovedToCartInput,
} from "@amicure/shared";
import { isProduction } from "../../../config/env";
import { getStorageProvider } from "../../../providers";
import {
  hasProductionStorage,
  runV3OcrAdapter,
  signPrivateDownloadToken,
  verifyPrivateDownloadToken,
} from "../../../providers/v3/adapters";
import { recordAudit } from "../../audit/service";
import { Medicine } from "../../medicines/model";
import { validateCart } from "../../v2/customer/catalog.service";
import {
  V3OcrJob,
  V3Prescription,
  V3PrivateBlob,
  type IV3OcrJob,
  type IV3Prescription,
  type IV3PrescriptionRevision,
} from "./models";
import { emitV3CustomerEvent } from "./realtime";

const REVIEWER_NOTICE =
  "Private clinical document. Only assigned verified pharmacists review this upload; OCR extraction never replaces pharmacist approval.";

const VERIFICATION_NOTICE_BY_STATUS: Record<V3PrescriptionReviewStatus, string> = {
  PENDING_REVIEW: "Pharmacist verification is pending. Prescription-required medicines stay gated until approved.",
  NEEDS_CLARIFICATION: "Pharmacist requested clarification or a clearer image. Upload a new revision to continue.",
  APPROVED: "Approved by a verified pharmacist for the exact listed items on this revision.",
  REJECTED: "Prescription was rejected by the reviewing pharmacist. Review reason below or upload a valid prescription.",
};

function decodeBase64Content(contentBase64: string): Buffer {
  const normalized = contentBase64.includes(",")
    ? contentBase64.slice(contentBase64.indexOf(",") + 1)
    : contentBase64;
  const buffer = Buffer.from(normalized, "base64");
  if (buffer.length === 0) {
    throw new PortalError("VALIDATION_ERROR", "Uploaded prescription file is empty.");
  }
  return buffer;
}

function validatePrescriptionFile(
  declaredMimeType: AllowedPrescriptionMimeType,
  buffer: Buffer,
): AllowedPrescriptionMimeType {
  if (!(ALLOWED_PRESCRIPTION_MIME_TYPES as readonly string[]).includes(declaredMimeType)) {
    throw new PortalError("VALIDATION_ERROR", "Unsupported prescription file type.");
  }
  if (buffer.length < MIN_PRESCRIPTION_BYTES || buffer.length > MAX_PRESCRIPTION_BYTES) {
    throw new PortalError(
      "VALIDATION_ERROR",
      `Prescription file must be between ${MIN_PRESCRIPTION_BYTES} bytes and ${MAX_PRESCRIPTION_BYTES} bytes.`,
    );
  }
  const detected = detectPrescriptionMime(buffer);
  if (!detected || detected !== declaredMimeType) {
    throw new PortalError(
      "VALIDATION_ERROR",
      "File content bytes do not match the declared JPEG, PNG, or PDF type.",
    );
  }
  return detected;
}

function toRevisionDto(rev: IV3PrescriptionRevision): V3PrescriptionSummaryDto["latestRevision"] {
  return {
    revision: rev.revision,
    fileName: rev.fileName,
    mimeType: rev.mimeType,
    sizeBytes: rev.sizeBytes,
    rotationDeg: rev.rotationDeg,
    purpose: rev.purpose,
    reviewerScopeNotice: rev.reviewerScopeNotice,
    uploadedAt: rev.uploadedAt.toISOString(),
    ocrStatus: rev.ocrStatus,
    reviewStatus: rev.reviewStatus,
    verificationNotice: VERIFICATION_NOTICE_BY_STATUS[rev.reviewStatus],
    clarificationRequest: rev.clarificationRequest,
    rejectionReason: (rev.rejectionReason as PrescriptionRejectionReason | null) ?? null,
    rejectionNote: rev.rejectionNote,
    invalidatedPreviousApproval: rev.invalidatedPreviousApproval,
    candidates: rev.candidates,
    approvedItems: rev.approvedItems,
    reviewedByPharmacistId: rev.reviewedByPharmacistId,
    reviewedAt: rev.reviewedAt ? rev.reviewedAt.toISOString() : null,
  };
}

export function toV3PrescriptionDto(doc: IV3Prescription): V3PrescriptionSummaryDto {
  const latest = doc.revisions[doc.revisions.length - 1];
  return {
    id: doc._id.toString(),
    orderId: doc.orderId,
    sourceType: doc.sourceType,
    sourceLabel: doc.sourceLabel,
    currentRevision: doc.currentRevision,
    ocrStatus: latest.ocrStatus,
    reviewStatus: latest.reviewStatus,
    approvalInvalidated: doc.approvalInvalidated,
    verificationNotice: VERIFICATION_NOTICE_BY_STATUS[latest.reviewStatus],
    latestRevision: toRevisionDto(latest),
    revisions: doc.revisions.map(toRevisionDto),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toOcrJobDto(job: IV3OcrJob): V3OcrJobDto {
  return {
    jobId: job._id.toString(),
    prescriptionId: job.prescriptionId,
    revision: job.revision,
    status: job.status,
    failureReason: job.failureReason,
    updatedAt: job.updatedAt.toISOString(),
  };
}

async function storePrivateFile(
  patientId: string,
  fileName: string,
  mimeType: AllowedPrescriptionMimeType,
  buffer: Buffer,
): Promise<{ storageKey: string; blobId: string | null }> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
  const storageKey = `v3-rx/${patientId}/${Date.now()}-${randomUUID()}-${safeName}`;

  if (hasProductionStorage()) {
    const storage = getStorageProvider();
    await storage.putObject({ key: storageKey, body: buffer, contentType: mimeType });
    return { storageKey, blobId: null };
  }

  if (isProduction()) {
    throw new PortalError(
      "PROVIDER_NOT_CONFIGURED",
      "Private prescription object storage is not configured in production.",
    );
  }

  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const blob = await V3PrivateBlob.create({
    patientId,
    mimeType,
    sizeBytes: buffer.length,
    sha256,
    data: buffer,
  });
  return { storageKey, blobId: blob._id.toString() };
}

export async function uploadV3Prescription(
  patientId: string,
  input: V3PrescriptionUploadInput,
): Promise<{ prescription: V3PrescriptionSummaryDto; ocrJob: V3OcrJobDto }> {
  const buffer = decodeBase64Content(input.contentBase64);
  const mimeType = validatePrescriptionFile(input.declaredMimeType, buffer);

  let existing: IV3Prescription | null = null;
  let nextRevision = 1;
  let invalidatedPreviousApproval = false;

  if (input.parentPrescriptionId) {
    existing = await V3Prescription.findOne({ _id: input.parentPrescriptionId, patientId });
    if (!existing) {
      throw new PortalError("NOT_FOUND", "The parent prescription was not found for this account.");
    }
    const priorLatest = existing.revisions[existing.revisions.length - 1];
    nextRevision = existing.currentRevision + 1;
    invalidatedPreviousApproval = priorLatest?.reviewStatus === "APPROVED" || existing.approvalInvalidated;
  }

  const { storageKey, blobId } = await storePrivateFile(patientId, input.fileName, mimeType, buffer);
  const uploadedAt = new Date();

  const newRevision: IV3PrescriptionRevision = {
    revision: nextRevision,
    storageKey,
    blobId,
    fileName: input.fileName,
    mimeType,
    sizeBytes: buffer.length,
    rotationDeg: input.rotationDeg,
    purpose: input.purpose,
    reviewerScopeNotice: REVIEWER_NOTICE,
    uploadedAt,
    ocrStatus: "QUEUED",
    reviewStatus: "PENDING_REVIEW",
    clarificationRequest: null,
    rejectionReason: null,
    rejectionNote: null,
    invalidatedPreviousApproval,
    candidates: [],
    approvedItems: [],
    reviewedByPharmacistId: null,
    reviewedAt: null,
  };

  const prescription = existing
    ? await (async () => {
        existing.currentRevision = nextRevision;
        existing.approvalInvalidated = invalidatedPreviousApproval;
        existing.revisions.push(newRevision);
        await existing.save();
        return existing;
      })()
    : await V3Prescription.create({
        patientId,
        orderId: input.orderId ?? null,
        sourceType: "patient_upload",
        sourceLabel: "Patient uploaded prescription",
        currentRevision: 1,
        approvalInvalidated: false,
        revisions: [newRevision],
      });

  const job = await V3OcrJob.create({
    patientId,
    prescriptionId: prescription._id.toString(),
    revision: nextRevision,
    status: "PROCESSING",
    failureReason: null,
  });

  // Match OCR candidates against the real active catalog (never fabricates medicines/strengths)
  const catalog = await Medicine.find({ status: "active" })
    .select("_id name genericName packSize")
    .limit(100)
    .lean();

  const ocrResult = runV3OcrAdapter({
    fileName: input.fileName,
    mimeType,
    ocrHintText: input.ocrHintText,
    catalogMedicines: catalog.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      genericName: m.genericName,
      packSize: m.packSize,
    })),
  });

  job.status = ocrResult.status;
  job.failureReason = ocrResult.failureReason;
  await job.save();

  const rev = prescription.revisions[prescription.revisions.length - 1];
  rev.ocrStatus = ocrResult.status;
  rev.candidates = ocrResult.candidates;
  // Critical invariant: OCR completion NEVER sets reviewStatus = "APPROVED"
  rev.reviewStatus = "PENDING_REVIEW";
  await prescription.save();

  emitV3CustomerEvent({
    patientId,
    event: "prescription.ocr.updated",
    entityId: prescription._id.toString(),
    revision: nextRevision,
    data: {
      ocrStatus: rev.ocrStatus,
      reviewStatus: rev.reviewStatus,
      candidateCount: rev.candidates.length,
    },
  });

  if (invalidatedPreviousApproval) {
    emitV3CustomerEvent({
      patientId,
      event: "prescription.review.updated",
      entityId: prescription._id.toString(),
      revision: nextRevision,
      data: {
        reviewStatus: "PENDING_REVIEW",
        approvalInvalidated: true,
      },
    });
  }

  void recordAudit({
    portal: "customer",
    actorId: patientId,
    actorRole: "customer",
    action: invalidatedPreviousApproval
      ? "v3.prescription.revision_invalidated_approval"
      : "v3.prescription.uploaded",
    resource: "prescription",
    resourceId: prescription._id.toString(),
    correlationId: `v3-rx-${prescription._id.toString()}`,
    meta: { revision: nextRevision, ocrStatus: rev.ocrStatus, mimeType },
  });

  return {
    prescription: toV3PrescriptionDto(prescription),
    ocrJob: toOcrJobDto(job),
  };
}

export async function listV3Prescriptions(patientId: string): Promise<V3PrescriptionSummaryDto[]> {
  const rows = await V3Prescription.find({ patientId }).sort({ createdAt: -1 }).limit(50);
  return rows.map(toV3PrescriptionDto);
}

export async function getV3PrescriptionById(
  patientId: string,
  prescriptionId: string,
): Promise<V3PrescriptionSummaryDto> {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  const doc = await V3Prescription.findOne({ _id: prescriptionId, patientId });
  if (!doc) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  return toV3PrescriptionDto(doc);
}

export async function retryV3OcrJob(
  patientId: string,
  prescriptionId: string,
): Promise<{ prescription: V3PrescriptionSummaryDto; ocrJob: V3OcrJobDto }> {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  const doc = await V3Prescription.findOne({ _id: prescriptionId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Prescription not found.");
  const latest = doc.revisions[doc.revisions.length - 1];

  const catalog = await Medicine.find({ status: "active" })
    .select("_id name genericName packSize")
    .limit(100)
    .lean();

  const result = runV3OcrAdapter({
    fileName: latest.fileName.replace(/unreadable|corrupt/gi, "retry"),
    mimeType: latest.mimeType,
    ocrHintText: latest.candidates.map((c) => c.rawText).join("\n") || undefined,
    catalogMedicines: catalog.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      genericName: m.genericName,
      packSize: m.packSize,
    })),
  });

  latest.ocrStatus = result.status;
  latest.candidates = result.candidates;
  await doc.save();

  const job = await V3OcrJob.create({
    patientId,
    prescriptionId: doc._id.toString(),
    revision: latest.revision,
    status: result.status,
    failureReason: result.failureReason,
  });

  emitV3CustomerEvent({
    patientId,
    event: "prescription.ocr.updated",
    entityId: doc._id.toString(),
    revision: latest.revision,
    data: { ocrStatus: latest.ocrStatus, reviewStatus: latest.reviewStatus },
  });

  return { prescription: toV3PrescriptionDto(doc), ocrJob: toOcrJobDto(job) };
}

export async function clarifyV3Candidate(
  patientId: string,
  prescriptionId: string,
  candidateId: string,
  input: V3ClarifyCandidateInput,
): Promise<V3PrescriptionSummaryDto> {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  const doc = await V3Prescription.findOne({ _id: prescriptionId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Prescription not found.");
  const latest = doc.revisions[doc.revisions.length - 1];
  const candidate = latest.candidates.find((c) => c.candidateId === candidateId);
  if (!candidate) throw new PortalError("NOT_FOUND", "OCR candidate not found.");

  candidate.customerClarification = input.clarificationNote;
  // Clarification does NOT approve a prescription; it remains pending pharmacist verification.
  doc.markModified("revisions");
  await doc.save();

  return toV3PrescriptionDto(doc);
}

/**
 * Pharmacist review hook (NOT exposed to customer role routes).
 * Enforces canonical pharmacist review states and binds approved items to exact revision.
 */
export async function applyV3PharmacistReview(input: {
  prescriptionId: string;
  revision: number;
  pharmacistId: string;
  decision: "APPROVED" | "REJECTED" | "NEEDS_CLARIFICATION";
  clarificationRequest?: string;
  rejectionReason?: PrescriptionRejectionReason;
  rejectionNote?: string;
  approvedItems?: Array<{
    medicineId: string;
    name: string;
    strength?: string | null;
    dosageForm?: string | null;
    unit?: string | null;
    approvedQuantity: number;
    rxRequired: boolean;
  }>;
}): Promise<V3PrescriptionSummaryDto> {
  const doc = await V3Prescription.findById(input.prescriptionId);
  if (!doc) throw new PortalError("NOT_FOUND", "Prescription not found.");
  const rev = doc.revisions.find((r) => r.revision === input.revision);
  if (!rev) throw new PortalError("NOT_FOUND", "Revision not found.");
  if (doc.currentRevision !== input.revision) {
    throw new PortalError("VERSION_CONFLICT", "Cannot review a stale prescription revision.");
  }

  rev.reviewStatus = input.decision;
  rev.reviewedByPharmacistId = input.pharmacistId;
  rev.reviewedAt = new Date();
  rev.clarificationRequest =
    input.decision === "NEEDS_CLARIFICATION" ? (input.clarificationRequest ?? "Please upload a clearer photo.") : null;
  rev.rejectionReason = input.decision === "REJECTED" ? (input.rejectionReason ?? "ILLEGIBLE") : null;
  rev.rejectionNote = input.decision === "REJECTED" ? (input.rejectionNote ?? null) : null;
  rev.approvedItems =
    input.decision === "APPROVED"
      ? (input.approvedItems ?? []).map((item) => ({
          medicineId: item.medicineId,
          name: item.name,
          strength: item.strength ?? null,
          dosageForm: item.dosageForm ?? null,
          unit: item.unit ?? null,
          approvedQuantity: item.approvedQuantity,
          rxRequired: item.rxRequired,
        }))
      : [];

  if (input.decision === "APPROVED") {
    doc.approvalInvalidated = false;
  }

  doc.markModified("revisions");
  await doc.save();

  emitV3CustomerEvent({
    patientId: doc.patientId,
    event: "prescription.review.updated",
    entityId: doc._id.toString(),
    revision: rev.revision,
    data: {
      reviewStatus: rev.reviewStatus,
      approvedItemCount: rev.approvedItems.length,
    },
  });

  return toV3PrescriptionDto(doc);
}

/**
 * Feeds explicitly customer-chosen items from an APPROVED current prescription revision
 * through V2 `validateCart` (live stock, pricing, and DDI safety checks). Never silently
 * substitutes brands or bypasses invalidated approvals.
 */
export async function validateApprovedRxItemsForCart(
  patientId: string,
  prescriptionId: string,
  input: V3SelectApprovedToCartInput,
): Promise<{ prescriptionId: string; revision: number; cart: CartValidateResponseDto }> {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  const doc = await V3Prescription.findOne({ _id: prescriptionId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Prescription not found.");
  const latest = doc.revisions[doc.revisions.length - 1];

  if (doc.approvalInvalidated || latest.reviewStatus !== "APPROVED") {
    throw new PortalError(
      "RX_NOT_APPROVED",
      "This prescription revision is not currently approved by a pharmacist.",
    );
  }

  const approvedById = new Map(latest.approvedItems.map((item) => [item.medicineId, item]));
  for (const picked of input.items) {
    const approved = approvedById.get(picked.medicineId);
    if (!approved) {
      throw new PortalError(
        "FORBIDDEN",
        "Selected medicine is not listed on the pharmacist-approved prescription revision.",
      );
    }
    if (picked.quantity > approved.approvedQuantity) {
      throw new PortalError(
        "VALIDATION_ERROR",
        `Quantity for ${approved.name} exceeds pharmacist-approved limit (${approved.approvedQuantity}).`,
      );
    }
  }

  const cart = await validateCart({
    storeId: input.storeId,
    items: input.items,
  });

  return {
    prescriptionId: doc._id.toString(),
    revision: doc.currentRevision,
    cart,
  };
}

export async function issueAuthorizedPrescriptionDownloadLink(
  patientId: string,
  prescriptionId: string,
): Promise<{ downloadPath: string; expiresInSeconds: number }> {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  const doc = await V3Prescription.findOne({ _id: prescriptionId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Prescription not found.");
  const latest = doc.revisions[doc.revisions.length - 1];

  if (!latest.blobId && hasProductionStorage()) {
    const url = await getStorageProvider().createSignedDownloadUrl({
      key: latest.storageKey,
      expiresInSeconds: PRESCRIPTION_SIGNED_URL_TTL_SECONDS,
    });
    return { downloadPath: url, expiresInSeconds: PRESCRIPTION_SIGNED_URL_TTL_SECONDS };
  }

  if (!latest.blobId) {
    throw new PortalError("NOT_FOUND", "Private prescription blob is unavailable.");
  }
  const token = signPrivateDownloadToken(
    latest.blobId,
    patientId,
    PRESCRIPTION_SIGNED_URL_TTL_SECONDS,
  );
  return {
    downloadPath: `/api/v3/customer/prescriptions/${doc._id.toString()}/download?token=${encodeURIComponent(token)}`,
    expiresInSeconds: PRESCRIPTION_SIGNED_URL_TTL_SECONDS,
  };
}

export async function readAuthorizedPrescriptionBlob(
  patientId: string,
  prescriptionId: string,
  token: string,
): Promise<{ mimeType: string; data: Buffer; fileName: string }> {
  const claims = verifyPrivateDownloadToken(token);
  if (!claims || claims.patientId !== patientId) {
    throw new PortalError("FORBIDDEN", "Download link is invalid, expired, or belongs to another account.");
  }
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new PortalError("NOT_FOUND", "Prescription not found.");
  }
  const doc = await V3Prescription.findOne({ _id: prescriptionId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Prescription not found.");
  const latest = doc.revisions[doc.revisions.length - 1];
  if (latest.blobId !== claims.blobId) {
    throw new PortalError("FORBIDDEN", "Download link does not match this prescription revision.");
  }
  const blob = await V3PrivateBlob.findOne({ _id: claims.blobId, patientId });
  if (!blob) throw new PortalError("NOT_FOUND", "Private prescription object not found.");

  void recordAudit({
    portal: "customer",
    actorId: patientId,
    actorRole: "customer",
    action: "v3.prescription.downloaded",
    resource: "prescription",
    resourceId: doc._id.toString(),
    correlationId: `v3-rx-dl-${doc._id.toString()}`,
    meta: { revision: latest.revision },
  });

  return { mimeType: blob.mimeType, data: blob.data, fileName: latest.fileName };
}
