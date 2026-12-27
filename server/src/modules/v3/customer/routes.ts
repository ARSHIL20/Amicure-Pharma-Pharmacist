import { Router, type NextFunction, type Request, type Response } from "express";
import {
  PortalError,
  V3AbhaLinkRequestInputSchema,
  V3AbhaVerifyInputSchema,
  V3AccessibilityPrefsSchema,
  V3AssistantQueryInputSchema,
  V3BookConsultationInputSchema,
  V3ClarifyCandidateInputSchema,
  V3CreateChatThreadInputSchema,
  V3CreateConsentGrantInputSchema,
  V3CreateHandoffInputSchema,
  V3CreateHealthRecordInputSchema,
  V3FunnelEventInputSchema,
  V3PrescriptionUploadInputSchema,
  V3RequestRecordCorrectionInputSchema,
  V3SelectApprovedToCartInputSchema,
  V3SendChatMessageInputSchema,
  V3VoiceTranscribeInputSchema,
  V3VoiceTtsInputSchema,
  V3_CONTRACT_VERSION,
  V3_LAUNCH_LANGUAGES,
} from "@amicure/shared";
import { v2ErrorHandler } from "../../../middleware/v2-error-handler";
import { getV3FeatureStatuses } from "../../../providers/v3/adapters";
import { readIdempotencyKey } from "../../idempotency/service";
import { createV3HandoffTicket, listV3HandoffTickets, queryV3Assistant } from "./assistant.service";
import { authenticateV3Customer } from "./auth";
import {
  createOrGetV3ChatThread,
  listV3ChatMessages,
  listV3ChatThreads,
  listVerifiedPharmacists,
  sendV3ChatMessage,
} from "./chat.service";
import {
  bookV3Consultation,
  cancelV3Consultation,
  getConsultationEPrescription,
  joinV3Consultation,
  listV3Consultations,
  listV3Doctors,
  readAuthorizedEPrescriptionBlob,
} from "./consultation.service";
import {
  createPatientHealthRecord,
  createV3ConsentGrant,
  getAbhaLinkStatus,
  getV3HealthTimeline,
  initiateAbhaLink,
  listV3ConsentGrants,
  recordV3FunnelEvent,
  requestHealthRecordCorrectionOrDeletion,
  revokeV3ConsentGrant,
  unlinkAbha,
  verifyAbhaLinkOtp,
} from "./health.service";
import {
  clarifyV3Candidate,
  getV3PrescriptionById,
  issueAuthorizedPrescriptionDownloadLink,
  listV3Prescriptions,
  readAuthorizedPrescriptionBlob,
  retryV3OcrJob,
  uploadV3Prescription,
  validateApprovedRxItemsForCart,
} from "./prescription.service";
import {
  getV3AccessibilityPrefs,
  synthesizeVoiceTts,
  transcribeAndSearchVoice,
  updateV3AccessibilityPrefs,
} from "./voice.service";

interface Parsable<TOutput> {
  safeParse(value: unknown):
    | { success: true; data: TOutput }
    | {
        success: false;
        error: { issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }> };
      };
}

function parseOrThrow<TOutput>(schema: Parsable<TOutput>, value: unknown): TOutput {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new PortalError(
      "VALIDATION_ERROR",
      "The request is not valid.",
      result.error.issues.map((issue) => ({
        path: issue.path.join(".") || "(root)",
        message: issue.message,
      })),
    );
  }
  return result.data;
}

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next);
  };

export function createV3CustomerRoutes(): Router {
  const router = Router();

  // Contract & feature-flag discovery (public metadata only, zero PHI)
  router.get("/contract", (_req, res) => {
    res.json({
      contractVersion: V3_CONTRACT_VERSION,
      foundationStatus: "ADMIN_V3_FOUNDATION_PENDING_DEV_ADAPTER",
      portal: "customer",
      launchLanguages: V3_LAUNCH_LANGUAGES,
      features: getV3FeatureStatuses(),
    });
  });

  // Every endpoint below strictly requires a customer token (V2 customer or V1 customer).
  router.use(authenticateV3Customer);

  // ── 1. Prescription Upload, OCR & Clarification ───────────────────────────
  router.get(
    "/prescriptions",
    asyncHandler(async (req, res) => {
      const data = await listV3Prescriptions(req.v3Customer!.patientId);
      res.json({ data });
    }),
  );

  router.post(
    "/prescriptions",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3PrescriptionUploadInputSchema, req.body);
      const result = await uploadV3Prescription(req.v3Customer!.patientId, input);
      res.status(201).json(result);
    }),
  );

  router.get(
    "/prescriptions/:id",
    asyncHandler(async (req, res) => {
      const prescription = await getV3PrescriptionById(req.v3Customer!.patientId, req.params.id);
      res.json({ prescription });
    }),
  );

  router.post(
    "/prescriptions/:id/ocr/retry",
    asyncHandler(async (req, res) => {
      const result = await retryV3OcrJob(req.v3Customer!.patientId, req.params.id);
      res.json(result);
    }),
  );

  router.post(
    "/prescriptions/:id/candidates/:candidateId/clarify",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3ClarifyCandidateInputSchema, req.body);
      const prescription = await clarifyV3Candidate(
        req.v3Customer!.patientId,
        req.params.id,
        req.params.candidateId,
        input,
      );
      res.json({ prescription });
    }),
  );

  router.post(
    "/prescriptions/:id/select-to-cart",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3SelectApprovedToCartInputSchema, req.body);
      const result = await validateApprovedRxItemsForCart(
        req.v3Customer!.patientId,
        req.params.id,
        input,
      );
      res.json(result);
    }),
  );

  router.get(
    "/prescriptions/:id/download-link",
    asyncHandler(async (req, res) => {
      const link = await issueAuthorizedPrescriptionDownloadLink(
        req.v3Customer!.patientId,
        req.params.id,
      );
      res.json(link);
    }),
  );

  router.get(
    "/prescriptions/:id/download",
    asyncHandler(async (req, res) => {
      const token = typeof req.query.token === "string" ? req.query.token : "";
      const blob = await readAuthorizedPrescriptionBlob(
        req.v3Customer!.patientId,
        req.params.id,
        token,
      );
      res.setHeader("Content-Type", blob.mimeType);
      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Content-Disposition", `inline; filename="${blob.fileName}"`);
      res.send(blob.data);
    }),
  );

  // ── 2. Grounded Medicine Assistant & Human Handoff ────────────────────────
  router.post(
    "/assistant/query",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3AssistantQueryInputSchema, req.body);
      const response = await queryV3Assistant(req.v3Customer!.patientId, input);
      res.json(response);
    }),
  );

  router.get(
    "/assistant/handoffs",
    asyncHandler(async (req, res) => {
      const tickets = await listV3HandoffTickets(req.v3Customer!.patientId);
      res.json({ data: tickets });
    }),
  );

  router.post(
    "/assistant/handoffs",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3CreateHandoffInputSchema, req.body);
      const ticket = await createV3HandoffTicket(req.v3Customer!.patientId, input);
      res.status(201).json({ ticket });
    }),
  );

  // ── 3. Voice Search, Indic TTS & Accessibility Settings ───────────────────
  router.post(
    "/voice/transcribe",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3VoiceTranscribeInputSchema, req.body);
      const result = await transcribeAndSearchVoice(input);
      res.json(result);
    }),
  );

  router.post(
    "/voice/tts",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3VoiceTtsInputSchema, req.body);
      const result = await synthesizeVoiceTts(input);
      res.json(result);
    }),
  );

  router.get(
    "/accessibility",
    asyncHandler(async (req, res) => {
      const prefs = await getV3AccessibilityPrefs(req.v3Customer!.patientId);
      res.json({ prefs });
    }),
  );

  router.put(
    "/accessibility",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3AccessibilityPrefsSchema, req.body);
      const prefs = await updateV3AccessibilityPrefs(req.v3Customer!.patientId, input);
      res.json({ prefs });
    }),
  );

  // ── 4. Verified Pharmacist 1-to-1 Chat ────────────────────────────────────
  router.get(
    "/pharmacists",
    asyncHandler(async (_req, res) => {
      const pharmacists = await listVerifiedPharmacists();
      res.json({ data: pharmacists });
    }),
  );

  router.get(
    "/pharmacist-chat/threads",
    asyncHandler(async (req, res) => {
      const threads = await listV3ChatThreads(req.v3Customer!.patientId);
      res.json({ data: threads });
    }),
  );

  router.post(
    "/pharmacist-chat/threads",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3CreateChatThreadInputSchema, req.body);
      const thread = await createOrGetV3ChatThread(req.v3Customer!.patientId, input);
      res.status(201).json({ thread });
    }),
  );

  router.get(
    "/pharmacist-chat/threads/:threadId/messages",
    asyncHandler(async (req, res) => {
      const limit = Number(req.query.limit ?? 50);
      const result = await listV3ChatMessages(
        req.v3Customer!.patientId,
        req.params.threadId,
        Number.isFinite(limit) ? limit : 50,
      );
      res.json(result);
    }),
  );

  router.post(
    "/pharmacist-chat/threads/:threadId/messages",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3SendChatMessageInputSchema, req.body);
      const message = await sendV3ChatMessage(
        req.v3Customer!.patientId,
        req.params.threadId,
        input,
      );
      res.status(201).json({ message });
    }),
  );

  // ── 5. Doctor Video Consultation & E-Prescription Receipt ─────────────────
  router.get(
    "/consultations/doctors",
    asyncHandler(async (_req, res) => {
      const doctors = await listV3Doctors();
      res.json({ data: doctors });
    }),
  );

  router.get(
    "/consultations",
    asyncHandler(async (req, res) => {
      const consultations = await listV3Consultations(req.v3Customer!.patientId);
      res.json({ data: consultations });
    }),
  );

  router.post(
    "/consultations",
    asyncHandler(async (req, res) => {
      const idempotencyKey = readIdempotencyKey(req);
      const input = parseOrThrow(V3BookConsultationInputSchema, req.body);
      const outcome = await bookV3Consultation(
        req.v3Customer!.patientId,
        input,
        idempotencyKey,
      );
      res.status(outcome.statusCode).json({
        consultation: outcome.body,
        replayed: outcome.replayed,
      });
    }),
  );

  router.post(
    "/consultations/:id/cancel",
    asyncHandler(async (req, res) => {
      const consultation = await cancelV3Consultation(req.v3Customer!.patientId, req.params.id);
      res.json({ consultation });
    }),
  );

  router.post(
    "/consultations/:id/join",
    asyncHandler(async (req, res) => {
      const join = await joinV3Consultation(req.v3Customer!.patientId, req.params.id);
      res.json(join);
    }),
  );

  router.get(
    "/consultations/:id/e-prescription",
    asyncHandler(async (req, res) => {
      const ePrescription = await getConsultationEPrescription(
        req.v3Customer!.patientId,
        req.params.id,
      );
      res.json({ ePrescription });
    }),
  );

  router.get(
    "/consultations/:id/e-prescription/download",
    asyncHandler(async (req, res) => {
      const token = typeof req.query.token === "string" ? req.query.token : "";
      const blob = await readAuthorizedEPrescriptionBlob(
        req.v3Customer!.patientId,
        req.params.id,
        token,
      );
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Content-Disposition", `attachment; filename="${blob.fileName}"`);
      res.send(blob.data);
    }),
  );

  // ── 6. Personal Health Dashboard, Consents, ABHA & Funnel Analytics ───────
  router.get(
    "/health-records",
    asyncHandler(async (req, res) => {
      const data = await getV3HealthTimeline(req.v3Customer!.patientId);
      res.json({ data });
    }),
  );

  router.post(
    "/health-records",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3CreateHealthRecordInputSchema, req.body);
      const record = await createPatientHealthRecord(req.v3Customer!.patientId, input);
      res.status(201).json({ record });
    }),
  );

  router.post(
    "/health-records/:id/correction-request",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3RequestRecordCorrectionInputSchema, req.body);
      const record = await requestHealthRecordCorrectionOrDeletion(
        req.v3Customer!.patientId,
        req.params.id,
        input,
      );
      res.json({ record });
    }),
  );

  router.get(
    "/consents",
    asyncHandler(async (req, res) => {
      const data = await listV3ConsentGrants(req.v3Customer!.patientId);
      res.json({ data });
    }),
  );

  router.post(
    "/consents",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3CreateConsentGrantInputSchema, req.body);
      const grant = await createV3ConsentGrant(req.v3Customer!.patientId, input);
      res.status(201).json({ grant });
    }),
  );

  router.post(
    "/consents/:id/revoke",
    asyncHandler(async (req, res) => {
      const grant = await revokeV3ConsentGrant(req.v3Customer!.patientId, req.params.id);
      res.json({ grant });
    }),
  );

  router.get(
    "/abha",
    asyncHandler(async (req, res) => {
      const abha = await getAbhaLinkStatus(req.v3Customer!.patientId);
      res.json({ abha });
    }),
  );

  router.post(
    "/abha/link",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3AbhaLinkRequestInputSchema, req.body);
      const abha = await initiateAbhaLink(req.v3Customer!.patientId, input);
      res.json({ abha });
    }),
  );

  router.post(
    "/abha/verify",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3AbhaVerifyInputSchema, req.body);
      const abha = await verifyAbhaLinkOtp(req.v3Customer!.patientId, input);
      res.json({ abha });
    }),
  );

  router.post(
    "/abha/unlink",
    asyncHandler(async (req, res) => {
      const abha = await unlinkAbha(req.v3Customer!.patientId);
      res.json({ abha });
    }),
  );

  router.post(
    "/analytics/funnel",
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(V3FunnelEventInputSchema, req.body);
      const result = await recordV3FunnelEvent(req.v3Customer!.patientId, input);
      res.status(202).json(result);
    }),
  );

  router.use((_req, _res, next) => {
    next(new PortalError("NOT_FOUND", "The requested V3 consumer endpoint was not found."));
  });

  router.use(v2ErrorHandler);

  return router;
}
