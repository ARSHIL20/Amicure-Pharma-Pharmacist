import type {
  CartValidateResponseDto,
  V3AbhaLinkRequestInput,
  V3AbhaLinkStatusDto,
  V3AbhaVerifyInput,
  V3AccessibilityPrefs,
  V3AssistantQueryInput,
  V3AssistantResponseDto,
  V3BookConsultationInput,
  V3ChatMessageDto,
  V3ChatThreadDto,
  V3ConsentGrantDto,
  V3ConsultationDto,
  V3ConsultationJoinDto,
  V3CreateChatThreadInput,
  V3CreateConsentGrantInput,
  V3CreateHandoffInput,
  V3CreateHealthRecordInput,
  V3DoctorEPrescriptionDto,
  V3DoctorProfileDto,
  V3FeatureStatus,
  V3FunnelEventInput,
  V3HandoffTicketDto,
  V3HealthRecordDto,
  V3LaunchLanguage,
  V3OcrJobDto,
  V3PrescriptionSummaryDto,
  V3PrescriptionUploadInput,
  V3RequestRecordCorrectionInput,
  V3SelectApprovedToCartInput,
  V3SendChatMessageInput,
  V3VoiceTranscribeInput,
  V3VoiceTranscribeResponse,
  V3VoiceTtsInput,
  V3VoiceTtsResponse,
} from "@amicure/shared";
import { tokenStorage } from "./client";
import { v2TokenStorage } from "./v2";

const V3_BASE = "/api/v3/customer";

export interface V3ContractDescriptor {
  contractVersion: string;
  foundationStatus: string;
  portal: string;
  launchLanguages: V3LaunchLanguage[];
  features: V3FeatureStatus[];
}

export class V3ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "UNKNOWN_ERROR") {
    super(message);
    this.name = "V3ApiError";
    this.status = status;
    this.code = code;
  }
}

function activeToken(): string | null {
  return v2TokenStorage.getToken() ?? tokenStorage.getToken();
}

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function v3Request<T>(
  path: string,
  options: RequestInit & { idempotent?: boolean; idempotencyKey?: string; skipAuth?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (!options.skipAuth) {
    const token = activeToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  if (options.idempotent || options.idempotencyKey) {
    headers.set("Idempotency-Key", options.idempotencyKey ?? makeIdempotencyKey("v3"));
  }

  let response: Response;
  try {
    response = await fetch(`${V3_BASE}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw new V3ApiError("Network connection failed. Please try again.", 0, "NETWORK_ERROR");
  }

  const text = await response.text().catch(() => "");
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object"
        ? (payload as { error?: { code?: string; message?: string }; message?: string })
        : null;
    const message =
      errObj?.error?.message ?? errObj?.message ?? `Request failed (${response.status})`;
    const code = errObj?.error?.code ?? "UNKNOWN_ERROR";
    throw new V3ApiError(message, response.status, code);
  }

  return payload as T;
}

export const v3Api = {
  getContract: () => v3Request<V3ContractDescriptor>("/contract", { skipAuth: true }),

  // ── Prescriptions & OCR ─────────────────────────────────────────────────
  listPrescriptions: () =>
    v3Request<{ data: V3PrescriptionSummaryDto[] }>("/prescriptions").then((r) => r.data),

  uploadPrescription: (input: V3PrescriptionUploadInput) =>
    v3Request<{ prescription: V3PrescriptionSummaryDto; ocrJob: V3OcrJobDto }>("/prescriptions", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  retryOcr: (id: string) =>
    v3Request<{ prescription: V3PrescriptionSummaryDto; ocrJob: V3OcrJobDto }>(
      `/prescriptions/${id}/ocr/retry`,
      { method: "POST" },
    ),

  clarifyCandidate: (id: string, candidateId: string, clarificationNote: string) =>
    v3Request<{ prescription: V3PrescriptionSummaryDto }>(
      `/prescriptions/${id}/candidates/${candidateId}/clarify`,
      { method: "POST", body: JSON.stringify({ clarificationNote }) },
    ).then((r) => r.prescription),

  selectApprovedToCart: (id: string, input: V3SelectApprovedToCartInput) =>
    v3Request<{ prescriptionId: string; revision: number; cart: CartValidateResponseDto }>(
      `/prescriptions/${id}/select-to-cart`,
      { method: "POST", body: JSON.stringify(input) },
    ),

  getPrescriptionDownloadLink: (id: string) =>
    v3Request<{ downloadPath: string; expiresInSeconds: number }>(
      `/prescriptions/${id}/download-link`,
    ),

  // ── Assistant & Handoffs ────────────────────────────────────────────────
  queryAssistant: (input: V3AssistantQueryInput) =>
    v3Request<V3AssistantResponseDto>("/assistant/query", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  listHandoffs: () =>
    v3Request<{ data: V3HandoffTicketDto[] }>("/assistant/handoffs").then((r) => r.data),

  createHandoff: (input: V3CreateHandoffInput) =>
    v3Request<{ ticket: V3HandoffTicketDto }>("/assistant/handoffs", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.ticket),

  // ── Voice & Accessibility ───────────────────────────────────────────────
  transcribeVoice: (input: V3VoiceTranscribeInput) =>
    v3Request<V3VoiceTranscribeResponse>("/voice/transcribe", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  synthesizeTts: (input: V3VoiceTtsInput) =>
    v3Request<V3VoiceTtsResponse>("/voice/tts", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  getAccessibilityPrefs: () =>
    v3Request<{ prefs: V3AccessibilityPrefs }>("/accessibility").then((r) => r.prefs),

  updateAccessibilityPrefs: (prefs: V3AccessibilityPrefs) =>
    v3Request<{ prefs: V3AccessibilityPrefs }>("/accessibility", {
      method: "PUT",
      body: JSON.stringify(prefs),
    }).then((r) => r.prefs),

  // ── Pharmacist Chat ─────────────────────────────────────────────────────
  listVerifiedPharmacists: () =>
    v3Request<{
      data: Array<{
        id: string;
        name: string;
        pharmacyName: string;
        verificationStatus: "VERIFIED";
        available: boolean;
      }>;
    }>("/pharmacists").then((r) => r.data),

  listChatThreads: () =>
    v3Request<{ data: V3ChatThreadDto[] }>("/pharmacist-chat/threads").then((r) => r.data),

  createChatThread: (input: V3CreateChatThreadInput) =>
    v3Request<{ thread: V3ChatThreadDto }>("/pharmacist-chat/threads", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.thread),

  listChatMessages: (threadId: string) =>
    v3Request<{ thread: V3ChatThreadDto; messages: V3ChatMessageDto[] }>(
      `/pharmacist-chat/threads/${threadId}/messages`,
    ),

  sendChatMessage: (threadId: string, input: V3SendChatMessageInput) =>
    v3Request<{ message: V3ChatMessageDto }>(
      `/pharmacist-chat/threads/${threadId}/messages`,
      { method: "POST", body: JSON.stringify(input) },
    ).then((r) => r.message),

  // ── Video Consultations & E-Prescriptions ───────────────────────────────
  listDoctors: () =>
    v3Request<{ data: V3DoctorProfileDto[] }>("/consultations/doctors").then((r) => r.data),

  listConsultations: () =>
    v3Request<{ data: V3ConsultationDto[] }>("/consultations").then((r) => r.data),

  bookConsultation: (input: V3BookConsultationInput, idempotencyKey?: string) =>
    v3Request<{ consultation: V3ConsultationDto; replayed: boolean }>("/consultations", {
      method: "POST",
      body: JSON.stringify(input),
      idempotent: true,
      idempotencyKey,
    }),

  cancelConsultation: (id: string) =>
    v3Request<{ consultation: V3ConsultationDto }>(`/consultations/${id}/cancel`, {
      method: "POST",
    }).then((r) => r.consultation),

  joinConsultation: (id: string) =>
    v3Request<V3ConsultationJoinDto>(`/consultations/${id}/join`, { method: "POST" }),

  getConsultationEPrescription: (id: string) =>
    v3Request<{ ePrescription: V3DoctorEPrescriptionDto }>(
      `/consultations/${id}/e-prescription`,
    ).then((r) => r.ePrescription),

  // ── Health Dashboard, Consents, ABHA & Funnel ───────────────────────────
  listHealthRecords: () =>
    v3Request<{ data: V3HealthRecordDto[] }>("/health-records").then((r) => r.data),

  createHealthRecord: (input: V3CreateHealthRecordInput) =>
    v3Request<{ record: V3HealthRecordDto }>("/health-records", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.record),

  requestRecordCorrection: (id: string, input: V3RequestRecordCorrectionInput) =>
    v3Request<{ record: V3HealthRecordDto }>(`/health-records/${id}/correction-request`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.record),

  listConsents: () =>
    v3Request<{ data: V3ConsentGrantDto[] }>("/consents").then((r) => r.data),

  createConsent: (input: V3CreateConsentGrantInput) =>
    v3Request<{ grant: V3ConsentGrantDto }>("/consents", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.grant),

  revokeConsent: (id: string) =>
    v3Request<{ grant: V3ConsentGrantDto }>(`/consents/${id}/revoke`, {
      method: "POST",
    }).then((r) => r.grant),

  getAbhaStatus: () =>
    v3Request<{ abha: V3AbhaLinkStatusDto }>("/abha").then((r) => r.abha),

  initiateAbhaLink: (input: V3AbhaLinkRequestInput) =>
    v3Request<{ abha: V3AbhaLinkStatusDto }>("/abha/link", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.abha),

  verifyAbhaOtp: (input: V3AbhaVerifyInput) =>
    v3Request<{ abha: V3AbhaLinkStatusDto }>("/abha/verify", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.abha),

  unlinkAbha: () =>
    v3Request<{ abha: V3AbhaLinkStatusDto }>("/abha/unlink", { method: "POST" }).then(
      (r) => r.abha,
    ),

  trackFunnelEvent: (input: V3FunnelEventInput) =>
    v3Request<{ recorded: true; event: string }>("/analytics/funnel", {
      method: "POST",
      body: JSON.stringify(input),
    }).catch(() => null),
};
