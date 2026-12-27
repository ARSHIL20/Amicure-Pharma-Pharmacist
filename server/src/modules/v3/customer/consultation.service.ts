import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import {
  PRESCRIPTION_SIGNED_URL_TTL_SECONDS,
  PortalError,
  type V3BookConsultationInput,
  type V3ConsultationDto,
  type V3ConsultationJoinDto,
  type V3DoctorEPrescriptionDto,
  type V3DoctorProfileDto,
} from "@amicure/shared";
import { isProduction } from "../../../config/env";
import {
  issueConsultationJoinToken,
  signPrivateDownloadToken,
  verifyPrivateDownloadToken,
} from "../../../providers/v3/adapters";
import { hashRequest, withIdempotency, type IdempotentOutcome } from "../../idempotency/service";
import {
  V3Consultation,
  V3DoctorEPrescription,
  V3DoctorVerification,
  V3FunnelEvent,
  V3OcrJob,
  V3Prescription,
  V3PrivateBlob,
  type IV3Consultation,
  type IV3DoctorEPrescription,
  type IV3DoctorVerification,
} from "./models";
import { emitV3CustomerEvent } from "./realtime";

function buildDefaultSlots(): string[] {
  const now = Date.now();
  return [1, 2, 4].map((hoursAhead) =>
    new Date(now + hoursAhead * 60 * 60 * 1000).toISOString(),
  );
}

async function ensureStarterDoctors(): Promise<void> {
  if (isProduction()) return;
  const count = await V3DoctorVerification.countDocuments();
  if (count > 0) return;

  const slots = buildDefaultSlots();
  await V3DoctorVerification.create([
    {
      name: "Dr. Ananya Sharma, MD",
      registrationNumber: "UPMC-44912",
      specialty: "General Medicine",
      languages: ["en", "hi", "bn"],
      verificationStatus: "VERIFIED",
      feePaise: 29900,
      available: true,
      availableSlots: slots,
      providerName: "dev-telehealth-directory",
    },
    {
      name: "Dr. Karthik Subramanian, MBBS",
      registrationNumber: "TNMC-88304",
      specialty: "Internal Medicine",
      languages: ["en", "ta", "te"],
      verificationStatus: "VERIFIED",
      feePaise: 34900,
      available: true,
      availableSlots: slots,
      providerName: "dev-telehealth-directory",
    },
  ]);
}

function toDoctorDto(doc: IV3DoctorVerification): V3DoctorProfileDto {
  return {
    id: doc._id.toString(),
    name: doc.name,
    registrationNumber: doc.registrationNumber,
    specialty: doc.specialty,
    languages: doc.languages,
    verificationStatus: doc.verificationStatus,
    feePaise: doc.feePaise,
    available: doc.available,
    availableSlots: doc.availableSlots,
    providerName: doc.providerName,
  };
}

function toConsultationDto(c: IV3Consultation): V3ConsultationDto {
  return {
    id: c._id.toString(),
    doctorId: c.doctorId,
    doctorName: c.doctorName,
    doctorRegistrationNumber: c.doctorRegistrationNumber,
    doctorVerificationStatus: c.doctorVerificationStatus,
    specialty: c.specialty,
    locale: c.locale,
    slotStart: c.slotStart.toISOString(),
    feePaise: c.feePaise,
    paymentRequired: c.paymentRequired,
    paymentStatus: c.paymentStatus,
    status: c.status,
    recordingEnabled: false,
    linkedEPrescriptionId: c.linkedEPrescriptionId,
    revision: c.revision,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export async function listV3Doctors(): Promise<V3DoctorProfileDto[]> {
  await ensureStarterDoctors();
  const docs = await V3DoctorVerification.find({ verificationStatus: "VERIFIED" })
    .sort({ name: 1 })
    .limit(25);
  return docs.map(toDoctorDto);
}

export async function bookV3Consultation(
  patientId: string,
  input: V3BookConsultationInput,
  idempotencyKey: string,
): Promise<IdempotentOutcome<V3ConsultationDto>> {
  return withIdempotency<V3ConsultationDto>(
    {
      actorId: patientId,
      resource: "session",
      key: `v3_consult:${idempotencyKey}`,
      requestHash: hashRequest(input),
    },
    async () => {
      if (!mongoose.isValidObjectId(input.doctorId)) {
        throw new PortalError("NOT_FOUND", "Doctor profile not found.");
      }
      const doctor = await V3DoctorVerification.findById(input.doctorId);
      if (!doctor || doctor.verificationStatus !== "VERIFIED") {
        throw new PortalError("FORBIDDEN", "Only verified doctors are eligible for consultation booking.");
      }
      if (!doctor.available) {
        throw new PortalError("CONFLICT", "Doctor is currently unavailable.");
      }

      const consultation = await V3Consultation.create({
        patientId,
        doctorId: doctor._id.toString(),
        doctorName: doctor.name,
        doctorRegistrationNumber: doctor.registrationNumber,
        doctorVerificationStatus: doctor.verificationStatus,
        specialty: doctor.specialty,
        locale: input.locale,
        slotStart: new Date(input.slotStart),
        chiefConcern: input.chiefConcern,
        consentAccepted: true,
        feePaise: doctor.feePaise,
        paymentRequired: doctor.feePaise > 0 && isProduction(),
        paymentStatus: doctor.feePaise > 0 && isProduction() ? "PENDING" : "NOT_REQUIRED",
        status: isProduction() ? "REQUESTED" : "CONFIRMED",
        recordingEnabled: false,
        linkedEPrescriptionId: null,
        revision: 1,
      });

      await V3FunnelEvent.create({
        patientId,
        event: "consultation_booked",
        consultationId: consultation._id.toString(),
        revision: 1,
      });

      emitV3CustomerEvent({
        patientId,
        event: "consultation.updated",
        entityId: consultation._id.toString(),
        revision: 1,
        data: { status: consultation.status },
      });

      return { statusCode: 201, body: toConsultationDto(consultation) };
    },
  );
}

export async function listV3Consultations(patientId: string): Promise<V3ConsultationDto[]> {
  const rows = await V3Consultation.find({ patientId }).sort({ createdAt: -1 }).limit(30);
  return rows.map(toConsultationDto);
}

export async function cancelV3Consultation(
  patientId: string,
  consultationId: string,
): Promise<V3ConsultationDto> {
  if (!mongoose.isValidObjectId(consultationId)) {
    throw new PortalError("NOT_FOUND", "Consultation not found.");
  }
  const doc = await V3Consultation.findOne({ _id: consultationId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Consultation not found.");
  if (["COMPLETED", "CANCELLED", "NO_SHOW"].includes(doc.status)) {
    throw new PortalError("STATE_TRANSITION_INVALID", `Consultation is already ${doc.status}.`);
  }
  doc.status = "CANCELLED";
  doc.revision += 1;
  await doc.save();

  emitV3CustomerEvent({
    patientId,
    event: "consultation.updated",
    entityId: doc._id.toString(),
    revision: doc.revision,
    data: { status: doc.status },
  });

  return toConsultationDto(doc);
}

export async function joinV3Consultation(
  patientId: string,
  consultationId: string,
): Promise<V3ConsultationJoinDto> {
  if (!mongoose.isValidObjectId(consultationId)) {
    throw new PortalError("NOT_FOUND", "Consultation not found.");
  }
  const doc = await V3Consultation.findOne({ _id: consultationId, patientId });
  if (!doc) throw new PortalError("NOT_FOUND", "Consultation not found.");
  if (!["CONFIRMED", "IN_PROGRESS"].includes(doc.status)) {
    throw new PortalError(
      "STATE_TRANSITION_INVALID",
      `Cannot join consultation in ${doc.status} state.`,
    );
  }

  // Expired window marks NO_SHOW rather than issuing a stale token.
  if (Date.now() - doc.slotStart.getTime() > 4 * 60 * 60 * 1000) {
    doc.status = "NO_SHOW";
    doc.revision += 1;
    await doc.save();
    throw new PortalError("STATE_TRANSITION_INVALID", "Consultation window expired (NO_SHOW).");
  }

  const joinResult = issueConsultationJoinToken({
    consultationId: doc._id.toString(),
    patientId,
    ttlSeconds: 900,
  });

  if (joinResult.providerAvailable) {
    doc.status = "IN_PROGRESS";
    doc.revision += 1;
    await doc.save();
  }

  return {
    consultationId: doc._id.toString(),
    providerAvailable: joinResult.providerAvailable,
    providerName: joinResult.providerName,
    channelName: joinResult.channelName,
    sessionToken: joinResult.sessionToken,
    expiresAt: joinResult.expiresAt,
    recordingEnabled: false,
    notice: joinResult.notice,
  };
}

/**
 * Receives an e-prescription from the consultation provider flow, records clinician provenance,
 * and routes it into `V3Prescription` with `reviewStatus: "PENDING_REVIEW"`.
 * Doctor issuance NEVER bypasses pharmacist dispensing verification.
 */
export async function receiveDoctorEPrescription(input: {
  patientId: string;
  consultationId: string;
  providerReference: string;
  items: Array<{
    medicineId: string | null;
    name: string;
    strength?: string | null;
    dosageForm?: string | null;
    instructions: string;
    quantity: number;
  }>;
}): Promise<V3DoctorEPrescriptionDto> {
  if (!mongoose.isValidObjectId(input.consultationId)) {
    throw new PortalError("NOT_FOUND", "Consultation not found.");
  }
  const consult = await V3Consultation.findOne({
    _id: input.consultationId,
    patientId: input.patientId,
  });
  if (!consult) throw new PortalError("NOT_FOUND", "Consultation not found.");

  // Create private provenance artifact (plain JSON/text summary — never a forged PDF pretending signature)
  const payloadBuf = Buffer.from(
    JSON.stringify(
      {
        documentType: "DOCTOR_E_PRESCRIPTION_RECORD",
        issuerDoctorId: consult.doctorId,
        issuerName: consult.doctorName,
        registrationNumber: consult.doctorRegistrationNumber,
        providerReference: input.providerReference,
        issuedAt: new Date().toISOString(),
        items: input.items,
      },
      null,
      2,
    ),
    "utf8",
  );
  const blob = await V3PrivateBlob.create({
    patientId: input.patientId,
    mimeType: "application/json",
    sizeBytes: payloadBuf.length,
    sha256: createHash("sha256").update(payloadBuf).digest("hex"),
    data: payloadBuf,
  });

  const issuedAt = new Date();
  const storageKey = `v3-epx/${input.patientId}/${Date.now()}-${randomUUID()}.json`;

  // Route into pharmacist review (`PENDING_REVIEW`) — never auto-approved.
  const v3Rx = await V3Prescription.create({
    patientId: input.patientId,
    orderId: null,
    sourceType: "doctor_eprescription",
    sourceLabel: `Doctor e-Prescription (${consult.doctorName} · Reg ${consult.doctorRegistrationNumber})`,
    currentRevision: 1,
    approvalInvalidated: false,
    revisions: [
      {
        revision: 1,
        storageKey,
        blobId: blob._id.toString(),
        fileName: `eprescription-${consult._id.toString().slice(-6)}.json`,
        mimeType: "application/json",
        sizeBytes: payloadBuf.length,
        rotationDeg: 0,
        purpose: "Telehealth doctor e-prescription awaiting mandatory pharmacist dispensing review",
        reviewerScopeNotice:
          "Doctor-issued e-prescription routed to verified pharmacist queue before dispensing.",
        uploadedAt: issuedAt,
        ocrStatus: "SUCCEEDED",
        reviewStatus: "PENDING_REVIEW",
        clarificationRequest: null,
        rejectionReason: null,
        rejectionNote: null,
        invalidatedPreviousApproval: false,
        candidates: input.items.map((item) => ({
          candidateId: randomUUID(),
          rawText: `${item.name} ${item.strength ?? ""} (${item.instructions})`.trim(),
          matchedMedicineId: item.medicineId,
          matchedName: item.name,
          strength: item.strength ?? null,
          dosageForm: item.dosageForm ?? null,
          unit: item.dosageForm ?? null,
          quantity: item.quantity,
          confidence: 1,
          lowConfidence: false,
          unmatched: !item.medicineId,
          customerClarification: null,
        })),
        approvedItems: [],
        reviewedByPharmacistId: null,
        reviewedAt: null,
      },
    ],
  });

  await V3OcrJob.create({
    patientId: input.patientId,
    prescriptionId: v3Rx._id.toString(),
    revision: 1,
    status: "SUCCEEDED",
    failureReason: null,
  });

  const eRx = await V3DoctorEPrescription.create({
    patientId: input.patientId,
    consultationId: consult._id.toString(),
    issuerDoctorId: consult.doctorId,
    issuerName: consult.doctorName,
    registrationNumber: consult.doctorRegistrationNumber,
    providerReference: input.providerReference,
    provenanceLabel: `Clinician-issued via ${consult.doctorName} (${consult.doctorRegistrationNumber})`,
    issuedAt,
    linkedV3PrescriptionId: v3Rx._id.toString(),
    blobId: blob._id.toString(),
    items: input.items.map((it) => ({
      medicineId: it.medicineId,
      name: it.name,
      strength: it.strength ?? null,
      dosageForm: it.dosageForm ?? null,
      instructions: it.instructions,
      quantity: it.quantity,
    })),
  });

  consult.status = "COMPLETED";
  consult.linkedEPrescriptionId = eRx._id.toString();
  consult.revision += 1;
  await consult.save();

  await V3FunnelEvent.create([
    {
      patientId: input.patientId,
      event: "consultation_completed",
      consultationId: consult._id.toString(),
      revision: consult.revision,
    },
    {
      patientId: input.patientId,
      event: "e_prescription_received",
      consultationId: consult._id.toString(),
      ePrescriptionId: eRx._id.toString(),
      revision: 1,
    },
  ]);

  emitV3CustomerEvent({
    patientId: input.patientId,
    event: "consultation.updated",
    entityId: consult._id.toString(),
    revision: consult.revision,
    data: {
      status: consult.status,
      linkedEPrescriptionId: eRx._id.toString(),
      linkedV3PrescriptionId: v3Rx._id.toString(),
    },
  });

  return toEPrescriptionDto(eRx, "PENDING_REVIEW", input.patientId);
}

function toEPrescriptionDto(
  eRx: IV3DoctorEPrescription,
  reviewStatus: "PENDING_REVIEW" | "NEEDS_CLARIFICATION" | "APPROVED" | "REJECTED",
  patientId: string,
): V3DoctorEPrescriptionDto {
  const token = signPrivateDownloadToken(eRx.blobId, patientId, PRESCRIPTION_SIGNED_URL_TTL_SECONDS);
  return {
    id: eRx._id.toString(),
    consultationId: eRx.consultationId,
    issuerDoctorId: eRx.issuerDoctorId,
    issuerName: eRx.issuerName,
    registrationNumber: eRx.registrationNumber,
    providerReference: eRx.providerReference,
    provenanceLabel: eRx.provenanceLabel,
    issuedAt: eRx.issuedAt.toISOString(),
    linkedV3PrescriptionId: eRx.linkedV3PrescriptionId,
    pharmacistReviewStatus: reviewStatus,
    items: eRx.items,
    authorizedDownloadPath: `/api/v3/customer/consultations/${eRx.consultationId}/e-prescription/download?token=${encodeURIComponent(token)}`,
  };
}

export async function getConsultationEPrescription(
  patientId: string,
  consultationId: string,
): Promise<V3DoctorEPrescriptionDto> {
  if (!mongoose.isValidObjectId(consultationId)) {
    throw new PortalError("NOT_FOUND", "Consultation e-prescription not found.");
  }
  const eRx = await V3DoctorEPrescription.findOne({ consultationId, patientId });
  if (!eRx) throw new PortalError("NOT_FOUND", "Consultation e-prescription not found.");

  const v3Rx = await V3Prescription.findById(eRx.linkedV3PrescriptionId);
  const latest = v3Rx?.revisions[v3Rx.revisions.length - 1];
  return toEPrescriptionDto(eRx, latest?.reviewStatus ?? "PENDING_REVIEW", patientId);
}

export async function readAuthorizedEPrescriptionBlob(
  patientId: string,
  consultationId: string,
  token: string,
): Promise<{ data: Buffer; fileName: string }> {
  const claims = verifyPrivateDownloadToken(token);
  if (!claims || claims.patientId !== patientId) {
    throw new PortalError("FORBIDDEN", "Invalid or expired download authorization.");
  }
  const eRx = await V3DoctorEPrescription.findOne({ consultationId, patientId });
  if (!eRx || eRx.blobId !== claims.blobId) {
    throw new PortalError("FORBIDDEN", "Download token does not match this e-prescription.");
  }
  const blob = await V3PrivateBlob.findOne({ _id: claims.blobId, patientId });
  if (!blob) throw new PortalError("NOT_FOUND", "E-prescription artifact not found.");
  return {
    data: blob.data,
    fileName: `doctor-eprescription-${consultationId.slice(-6)}.json`,
  };
}
