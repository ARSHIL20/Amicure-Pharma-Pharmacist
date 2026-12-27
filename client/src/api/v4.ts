import type {
  CartValidateResponseDto,
  V4BookVisitInput,
  V4ClaimStatus,
  V4ConfirmRefillDraftInput,
  V4CreateClaimInput,
  V4CreateDonationInput,
  V4CreateLabBookingInput,
  V4CreateRefillDraftInput,
  V4DonationStatus,
  V4EligibilityCheckInput,
  V4EligibilityOutcome,
  V4EmergencyPassportDto,
  V4EmergencyPassportInput,
  V4FlagDescriptor,
  V4LabBookingStatus,
  V4RefillDraftStatus,
  V4ResubmitClaimInput,
  V4ScheduleDonationPickupInput,
  V4SosCreateInput,
  V4SosIncidentDto,
  V4VisitStatus,
} from "@amicure/shared";
import { tokenStorage } from "./client";
import { v2TokenStorage } from "./v2";

const V4_BASE = "/api/v2/customer/v4";

export class V4ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "UNKNOWN_ERROR") {
    super(message);
    this.name = "V4ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface V4ContractResponse {
  contractVersion: string;
  foundationStatus: string;
  emergencyNumber: string;
  features: V4FlagDescriptor[];
  reviewedEmergencyCopy: Record<
    "en" | "hi" | "bn" | "ta" | "te",
    {
      reviewed: boolean;
      call112Label: string;
      emergencyNumber: string;
      noConfirmedResponder: string;
    }
  >;
  voiceSupport?: {
    supported: boolean;
    message?: string;
  };
}

export interface V4PublicEmergencyInfo {
  emergencyNumber: string;
  dialUri: string;
  reviewedCopy: V4ContractResponse["reviewedEmergencyCopy"];
  partnerDispatchAvailable: boolean;
}

export interface V4ConsentHistoryEntry {
  consentId: string;
  sosIncidentId: string;
  responderLabel: string;
  state: "ACTIVE" | "REVOKED" | "EXPIRED";
  sharedFields: string[];
  expiresAt: string;
  accessHistory: Array<{
    accessedBy: string;
    accessedAt: string;
    fieldsRead: string[];
  }>;
}

export interface V4VisitSlotDto {
  slotId: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  zonePinCode: string;
  slotLabel: string;
  slotStart: string;
  mode: "IMMEDIATE" | "SCHEDULED";
  feePaise: number;
  available: boolean;
  etaTargetMinutes: number | null;
  cancellationTerms: string;
  revision: number;
}

export interface V4VisitBookingDto {
  id: string;
  doctorId: string;
  doctorName: string;
  slotId: string;
  mode: "IMMEDIATE" | "SCHEDULED";
  zonePinCode: string;
  addressLine: string;
  chiefConcern: string;
  feePaise: number;
  etaTargetMinutes: number | null;
  cancellationTerms: string;
  status: V4VisitStatus;
  refundPaise: number;
  linkedV3PrescriptionId: string | null;
  revision: number;
  createdAt: string;
}

export interface V4LabTestCatalogDto {
  testCode: string;
  testName: string;
  partnerName: string;
  preparationInstructions: string;
  pricePaise: number;
  zones: string[];
}

export interface V4LabBookingDto {
  id: string;
  testCode: string;
  testName: string;
  preparationInstructions: string;
  partnerName: string;
  slotWindow: string;
  zonePinCode: string;
  collectionAddress: string;
  pricePaise: number;
  status: V4LabBookingStatus;
  hasReport: boolean;
  savedToHealthRecordId: string | null;
  logisticsTaskId: string | null;
  revision: number;
  createdAt: string;
}

export interface V4DonationDto {
  id: string;
  medicineName: string;
  packDescription: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  sealIntact: boolean;
  storageDeclaration: string;
  hasLabelUpload: boolean;
  status: V4DonationStatus;
  rejectionReason: string | null;
  ngoPartnerName: string | null;
  pickupAddress: string | null;
  pickupWindow: string | null;
  logisticsTaskId: string | null;
  acknowledgementId: string | null;
  acknowledgementText: string | null;
  taxEligible: false;
  revision: number;
  createdAt: string;
}

export interface V4EligibilityCheckDto {
  id: string;
  partnerCode: string;
  maskedMemberId: string;
  outcome: V4EligibilityOutcome;
  coverageLimitPaise: number;
  notice: string;
  createdAt: string;
}

export interface V4InsuranceClaimDto {
  id: string;
  eligibilityCheckId: string;
  amountPaise: number;
  evidenceRecordIds: string[];
  status: V4ClaimStatus;
  infoRequestPrompt: string | null;
  notes: string;
  rejectionReason: string | null;
  settledPaise: number;
  revision: number;
  createdAt: string;
}

export interface V4BenefitPlanDto {
  employerLabel: string;
  planName: string;
  annualCapPaise: number;
  usedPaise: number;
  remainingCapPaise: number;
  exhausted: boolean;
  expiresAt: string;
  privacyNotice: string;
}

export interface V4BenefitPreviewDto {
  billAmountPaise: number;
  employerCoveredPaise: number;
  patientPayablePaise: number;
  exhausted: boolean;
}

export interface V4AyushItemDto {
  code: string;
  name: string;
  classicalReference: string;
  packSize: string;
  pricePaise: number;
  approvalStatus: "APPROVED";
}

export interface V4RefillDraftDto {
  id: string;
  sourceChannel: "ALEXA_LINKED" | "GOOGLE_ASSISTANT_LINKED" | "VOICE_INTENT";
  spokenText: string;
  status: V4RefillDraftStatus;
  ambiguousMatches: Array<{
    medicineId: string;
    name: string;
    packSize: string | null;
    rxRequired: boolean;
  }>;
  selectedMedicineId?: string | null;
  selectedQuantity?: number | null;
  revision: number;
  notice?: string;
}

export interface V4SummaryCounts {
  sos: number;
  visits: number;
  labs: number;
  donations: number;
  claims: number;
  hasEmployerPlan: boolean;
}

function activeToken(): string | null {
  return v2TokenStorage.getToken() ?? tokenStorage.getToken();
}

export function makeV4IdempotencyKey(prefix: string): string {
  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const key = `${prefix}-${randomPart}`;
  return key.length >= 8 ? key : `${key}-00000000`;
}

let v4RefreshInFlight: Promise<string | null> | null = null;

async function refreshSessionTokenSingleFlight(): Promise<string | null> {
  if (!v4RefreshInFlight) {
    v4RefreshInFlight = (async () => {
      try {
        const res = await fetch("/api/v1/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        });
        if (!res.ok) return null;
        const body = (await res.json().catch(() => null)) as { accessToken?: string } | null;
        const nextToken = typeof body?.accessToken === "string" ? body.accessToken : null;
        if (nextToken) {
          tokenStorage.setToken(nextToken);
        }
        return nextToken;
      } catch {
        return null;
      } finally {
        v4RefreshInFlight = null;
      }
    })();
  }
  return v4RefreshInFlight;
}

async function v4Request<T>(
  path: string,
  options: RequestInit & {
    idempotent?: boolean;
    idempotencyKey?: string;
    skipAuth?: boolean;
    _retry?: boolean;
  } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (!options.skipAuth) {
    const token = activeToken();
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }
  if (options.idempotent || options.idempotencyKey) {
    headers.set("Idempotency-Key", options.idempotencyKey ?? makeV4IdempotencyKey("v4req"));
  }

  let response: Response;
  try {
    response = await fetch(`${V4_BASE}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw new V4ApiError(
      "Network connection failed. Retry safely or use 112 directly for emergencies.",
      0,
      "NETWORK_ERROR",
    );
  }

  // Restore session silently after full page reload via httpOnly refresh cookie (single-flight)
  if (response.status === 401 && !options._retry && !options.skipAuth) {
    const refreshed = await refreshSessionTokenSingleFlight();
    if (refreshed) {
      return v4Request<T>(path, {
        ...options,
        _retry: true,
        headers: {
          ...(options.headers instanceof Headers
            ? Object.fromEntries(options.headers.entries())
            : (options.headers as Record<string, string> | undefined)),
          Authorization: `Bearer ${refreshed}`,
        },
      });
    }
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
    const rawMessage = errObj?.error?.message ?? errObj?.message;
    const code = errObj?.error?.code ?? (response.status === 503 ? "SERVICE_UNAVAILABLE" : "UNKNOWN_ERROR");

    if (response.status === 401) {
      // Clear stale in-memory bearer tokens when refresh fails or session is revoked.
      v2TokenStorage.clearToken();
      tokenStorage.clearToken();
      throw new V4ApiError(
        rawMessage ?? "Your session expired. Sign in again; call 112 directly for urgent medical emergencies.",
        401,
        code,
      );
    }

    if (response.status === 403) {
      throw new V4ApiError(
        rawMessage ?? "This feature is unavailable or disabled for your account/portal.",
        403,
        code,
      );
    }

    if (response.status === 409) {
      throw new V4ApiError(
        rawMessage ?? "State updated elsewhere. Refresh to load the latest status before trying again.",
        409,
        code,
      );
    }

    if (response.status === 503) {
      throw new V4ApiError(
        rawMessage ?? "Partner service is temporarily unavailable. Please check latest state before retrying.",
        503,
        code,
      );
    }

    throw new V4ApiError(rawMessage ?? `Request failed (${response.status})`, response.status, code);
  }

  return payload as T;
}

export const v4Api = {
  // Public endpoints (available before login & even when V4 flags are OFF)
  getContract: () => v4Request<V4ContractResponse>("/contract", { skipAuth: true }),

  getPublicEmergencyInfo: () =>
    v4Request<V4PublicEmergencyInfo>("/emergency/public-info", { skipAuth: true }),

  // Case Tracker Summary
  getSummary: () => v4Request<{ activeCounts: V4SummaryCounts }>("/summary").then((r) => r.activeCounts),

  // Emergency Passport & Scoped Consents
  getPassport: () =>
    v4Request<{ passport: V4EmergencyPassportDto; consents: V4ConsentHistoryEntry[] }>("/passport"),

  savePassport: (input: V4EmergencyPassportInput) =>
    v4Request<{ passport: V4EmergencyPassportDto }>("/passport", {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.passport),

  revokeConsent: (consentId: string) =>
    v4Request<{ consentId: string; state: "REVOKED" }>(`/passport/consents/${consentId}/revoke`, {
      method: "POST",
    }),

  // Emergency SOS
  listSos: () => v4Request<{ data: V4SosIncidentDto[] }>("/sos").then((r) => r.data),

  createSos: (input: V4SosCreateInput, idempotencyKey?: string) =>
    v4Request<{ incident: V4SosIncidentDto; replayed: boolean }>("/sos", {
      method: "POST",
      body: JSON.stringify(input),
      idempotent: true,
      idempotencyKey,
    }),

  getSosById: (id: string) =>
    v4Request<{ incident: V4SosIncidentDto }>(`/sos/${id}`).then((r) => r.incident),

  cancelSos: (id: string, expectedRevision: number) =>
    v4Request<{ incident: V4SosIncidentDto }>(`/sos/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ expectedRevision }),
    }).then((r) => r.incident),

  // Doctor Home Visits
  listVisitSlots: () =>
    v4Request<{ data: V4VisitSlotDto[] }>("/visits/slots").then((r) => r.data),

  listVisits: () => v4Request<{ data: V4VisitBookingDto[] }>("/visits").then((r) => r.data),

  bookVisit: (input: V4BookVisitInput, idempotencyKey?: string) =>
    v4Request<{ visit: V4VisitBookingDto; replayed: boolean }>("/visits", {
      method: "POST",
      body: JSON.stringify(input),
      idempotent: true,
      idempotencyKey,
    }),

  cancelVisit: (id: string, expectedRevision: number, reason?: string) =>
    v4Request<{ visit: V4VisitBookingDto }>(`/visits/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ expectedRevision, reason }),
    }).then((r) => r.visit),

  // Home Lab Testing
  listLabTests: () =>
    v4Request<{ data: V4LabTestCatalogDto[] }>("/lab-bookings/tests").then((r) => r.data),

  listLabBookings: () =>
    v4Request<{ data: V4LabBookingDto[] }>("/lab-bookings").then((r) => r.data),

  createLabBooking: (input: V4CreateLabBookingInput, idempotencyKey?: string) =>
    v4Request<{ booking: V4LabBookingDto; replayed: boolean }>("/lab-bookings", {
      method: "POST",
      body: JSON.stringify(input),
      idempotent: true,
      idempotencyKey,
    }),

  cancelLabBooking: (id: string, expectedRevision: number) =>
    v4Request<{ booking: V4LabBookingDto }>(`/lab-bookings/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ expectedRevision }),
    }).then((r) => r.booking),

  getLabReportLink: (id: string) =>
    v4Request<{ downloadPath: string; expiresInSeconds: number }>(
      `/lab-bookings/${id}/report-link`,
    ),

  fetchAuthorizedLabReportText: async (downloadPath: string): Promise<string> => {
    const token = activeToken();
    const res = await fetch(downloadPath, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: "include",
    });
    if (!res.ok) {
      throw new V4ApiError("Lab report link expired or unauthorized. Request a fresh download link.", res.status, "FORBIDDEN");
    }
    return res.text();
  },

  saveLabReportToHistory: (id: string) =>
    v4Request<{ recordId: string; booking: V4LabBookingDto }>(
      `/lab-bookings/${id}/save-to-history`,
      { method: "POST" },
    ),

  // Medicine Donations (non-tax)
  listDonations: () => v4Request<{ data: V4DonationDto[] }>("/donations").then((r) => r.data),

  createDonation: (input: V4CreateDonationInput, idempotencyKey?: string) =>
    v4Request<{ donation: V4DonationDto; replayed: boolean }>("/donations", {
      method: "POST",
      body: JSON.stringify(input),
      idempotent: true,
      idempotencyKey,
    }),

  scheduleDonationPickup: (id: string, input: V4ScheduleDonationPickupInput) =>
    v4Request<{ donation: V4DonationDto }>(`/donations/${id}/schedule-pickup`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.donation),

  // Insurance Eligibility & Claims
  listEligibility: () =>
    v4Request<{ data: V4EligibilityCheckDto[] }>("/eligibility").then((r) => r.data),

  checkEligibility: (input: V4EligibilityCheckInput) =>
    v4Request<{ check: V4EligibilityCheckDto }>("/eligibility/check", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.check),

  listClaims: () => v4Request<{ data: V4InsuranceClaimDto[] }>("/claims").then((r) => r.data),

  createClaim: (input: V4CreateClaimInput, idempotencyKey?: string) =>
    v4Request<{ claim: V4InsuranceClaimDto; replayed: boolean }>("/claims", {
      method: "POST",
      body: JSON.stringify(input),
      idempotent: true,
      idempotencyKey,
    }),

  resubmitClaim: (id: string, input: V4ResubmitClaimInput) =>
    v4Request<{ claim: V4InsuranceClaimDto }>(`/claims/${id}/resubmit`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.claim),

  // Employer Benefits
  getBenefits: () => v4Request<{ plan: V4BenefitPlanDto | null }>("/benefits").then((r) => r.plan),

  previewBenefitCoPay: (billAmountPaise: number) =>
    v4Request<{ preview: V4BenefitPreviewDto }>("/benefits/preview", {
      method: "POST",
      body: JSON.stringify({ billAmountPaise }),
    }).then((r) => r.preview),

  // AYUSH & Refill Drafts
  listAyush: () => v4Request<{ data: V4AyushItemDto[] }>("/ayush").then((r) => r.data),

  listRefillDrafts: () =>
    v4Request<{ data: V4RefillDraftDto[] }>("/refill-drafts").then((r) => r.data),

  createRefillDraft: (input: V4CreateRefillDraftInput) =>
    v4Request<{ draft: V4RefillDraftDto }>("/refill-drafts", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.draft),

  confirmRefillDraft: (id: string, input: V4ConfirmRefillDraftInput) =>
    v4Request<{
      draftId: string;
      status: V4RefillDraftStatus;
      revision: number;
      cart: CartValidateResponseDto;
    }>(`/refill-drafts/${id}/confirm`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
};
