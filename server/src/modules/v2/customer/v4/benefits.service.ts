import mongoose from "mongoose";
import {
  PortalError,
  type V4ConfirmRefillDraftInput,
  type V4CreateClaimInput,
  type V4CreateRefillDraftInput,
  type V4EligibilityCheckInput,
  type V4ResubmitClaimInput,
} from "@amicure/shared";
import { isProduction } from "../../../../config/env";
import { Medicine } from "../../../medicines/model";
import { Pharmacy } from "../../../pharmacies/model";
import { validateCart } from "../catalog.service";
import { requireV4Flag } from "./flags";
import {
  V4AyushItem,
  V4BenefitPlan,
  V4EligibilityCheck,
  V4InsuranceClaim,
  V4RefillDraft,
  type IV4EligibilityCheck,
  type IV4InsuranceClaim,
} from "./models";

// ─── 1. Insurance Eligibility & Claims (/eligibility, /claims) ───────────────

function maskMemberId(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 4) return "****";
  return `****-****-${trimmed.slice(-4)}`;
}

function toEligibilityDto(doc: IV4EligibilityCheck) {
  return {
    id: doc._id.toString(),
    partnerCode: doc.partnerCode,
    maskedMemberId: doc.maskedMemberId,
    outcome: doc.outcome,
    coverageLimitPaise: doc.coverageLimitPaise,
    notice: doc.notice,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toClaimDto(doc: IV4InsuranceClaim) {
  return {
    id: doc._id.toString(),
    eligibilityCheckId: doc.eligibilityCheckId,
    amountPaise: doc.amountPaise,
    evidenceRecordIds: doc.evidenceRecordIds,
    status: doc.status,
    infoRequestPrompt: doc.infoRequestPrompt,
    notes: doc.notes,
    rejectionReason: doc.rejectionReason,
    settledPaise: doc.settledPaise,
    revision: doc.revision,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function runInsuranceEligibilityCheck(
  patientId: string,
  input: V4EligibilityCheckInput,
) {
  requireV4Flag("FLAG_V4_INSURANCE");
  const normalized = input.memberIdentifier.trim().toUpperCase();

  let outcome: "ELIGIBLE" | "INCONCLUSIVE" | "NOT_ELIGIBLE" | "PROVIDER_UNAVAILABLE" = "ELIGIBLE";
  let coverageLimitPaise = 500000;
  let notice =
    "Ayushman Bharat partner eligibility verified (simulated). Linking ABHA separately does not imply insurance coverage.";

  if (normalized.startsWith("INCON")) {
    outcome = "INCONCLUSIVE";
    coverageLimitPaise = 0;
    notice = "Partner gateway returned INCONCLUSIVE. Provide supporting ID or confirm manually.";
  } else if (normalized.startsWith("NONE") || normalized.startsWith("DENY")) {
    outcome = "NOT_ELIGIBLE";
    coverageLimitPaise = 0;
    notice = "Member identifier is not eligible under this active Ayushman Bharat family plan.";
  } else if (normalized.startsWith("UNAVAIL")) {
    outcome = "PROVIDER_UNAVAILABLE";
    coverageLimitPaise = 0;
    notice = "Ayushman Bharat partner gateway unavailable; you may retry or pay normally.";
  }

  const check = await V4EligibilityCheck.create({
    patientId,
    partnerCode: input.partnerCode,
    maskedMemberId: maskMemberId(input.memberIdentifier),
    consentAccepted: input.eligibilityConsentAccepted,
    outcome,
    coverageLimitPaise,
    notice,
  });
  return toEligibilityDto(check);
}

export async function listEligibilityChecks(patientId: string) {
  const rows = await V4EligibilityCheck.find({ patientId }).sort({ createdAt: -1 }).limit(15);
  return rows.map(toEligibilityDto);
}

export async function createInsuranceClaim(
  patientId: string,
  input: V4CreateClaimInput,
  idempotencyKey: string,
) {
  requireV4Flag("FLAG_V4_INSURANCE");
  const existing = await V4InsuranceClaim.findOne({ patientId, idempotencyKey });
  if (existing) return { claim: toClaimDto(existing), replayed: true };

  if (!mongoose.isValidObjectId(input.eligibilityCheckId)) {
    throw new PortalError("NOT_FOUND", "Eligibility check record not found.");
  }
  const elig = await V4EligibilityCheck.findOne({ _id: input.eligibilityCheckId, patientId });
  if (!elig) throw new PortalError("NOT_FOUND", "Eligibility check record not found.");
  if (elig.outcome !== "ELIGIBLE") {
    throw new PortalError(
      "STATE_TRANSITION_INVALID",
      `Cannot file a claim with eligibility outcome ${elig.outcome}.`,
    );
  }

  const claim = await V4InsuranceClaim.create({
    patientId,
    idempotencyKey,
    eligibilityCheckId: elig._id.toString(),
    amountPaise: input.amountPaise,
    evidenceRecordIds: input.evidenceRecordIds,
    status: "SUBMITTED",
    infoRequestPrompt: null,
    notes: input.notes,
    rejectionReason: null,
    settledPaise: 0,
    revision: 1,
  });
  return { claim: toClaimDto(claim), replayed: false };
}

export async function listInsuranceClaims(patientId: string) {
  const rows = await V4InsuranceClaim.find({ patientId }).sort({ createdAt: -1 }).limit(20);
  return rows.map(toClaimDto);
}

export async function resubmitClaimWithEvidence(
  patientId: string,
  claimId: string,
  input: V4ResubmitClaimInput,
) {
  requireV4Flag("FLAG_V4_INSURANCE");
  if (!mongoose.isValidObjectId(claimId)) throw new PortalError("NOT_FOUND", "Claim not found.");
  const claim = await V4InsuranceClaim.findOne({ _id: claimId, patientId });
  if (!claim) throw new PortalError("NOT_FOUND", "Claim not found.");
  if (claim.revision !== input.expectedRevision) {
    throw new PortalError("VERSION_CONFLICT", "Claim changed; refresh before submitting extra evidence.");
  }
  if (claim.status !== "NEEDS_INFO") {
    throw new PortalError("STATE_TRANSITION_INVALID", `Claim is ${claim.status}, not NEEDS_INFO.`);
  }

  const merged = Array.from(new Set([...claim.evidenceRecordIds, ...input.additionalEvidenceRecordIds]));
  claim.evidenceRecordIds = merged;
  claim.notes = `${claim.notes} | Resubmitted: ${input.responseNote}`;
  claim.status = "SUBMITTED";
  claim.infoRequestPrompt = null;
  claim.revision += 1;
  await claim.save();
  return toClaimDto(claim);
}

export async function updateClaimPartnerDecision(input: {
  patientId: string;
  claimId: string;
  status: "NEEDS_INFO" | "APPROVED" | "REJECTED" | "SETTLED";
  promptOrReason?: string;
  settledPaise?: number;
}) {
  const claim = await V4InsuranceClaim.findOne({ _id: input.claimId, patientId: input.patientId });
  if (!claim) throw new PortalError("NOT_FOUND", "Claim not found.");
  claim.status = input.status;
  if (input.status === "NEEDS_INFO") {
    claim.infoRequestPrompt = input.promptOrReason ?? "Upload itemized pharmacy invoice.";
  } else if (input.status === "REJECTED") {
    claim.rejectionReason = input.promptOrReason ?? "Claim outside covered benefit terms.";
  } else if (input.status === "SETTLED") {
    claim.settledPaise = input.settledPaise ?? claim.amountPaise;
  }
  claim.revision += 1;
  await claim.save();
  return toClaimDto(claim);
}

// ─── 2. Employer Benefit Plan (/benefits) ────────────────────────────────────

export async function getPatientBenefitPlan(patientId: string) {
  requireV4Flag("FLAG_V4_BENEFITS");
  let plan = await V4BenefitPlan.findOne({ patientId });
  if (!plan && !isProduction()) {
    plan = await V4BenefitPlan.create({
      patientId,
      employerLabel: "Partner Employer OPD Group",
      planName: "Annual Pharmacy & Diagnostics Allowance",
      annualCapPaise: 250000,
      usedPaise: 50000,
      expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    });
  }
  if (!plan) return null;

  const isExpired = plan.expiresAt.getTime() <= Date.now();
  const remainingCapPaise = isExpired ? 0 : Math.max(0, plan.annualCapPaise - plan.usedPaise);

  return {
    employerLabel: plan.employerLabel,
    planName: plan.planName,
    annualCapPaise: plan.annualCapPaise,
    usedPaise: plan.usedPaise,
    remainingCapPaise,
    exhausted: remainingCapPaise === 0,
    expiresAt: plan.expiresAt.toISOString(),
    privacyNotice:
      "Employers only see aggregated plan utilization. Individual medicines, lab reports, and health records stay strictly private.",
  };
}

export async function previewBenefitCoPay(patientId: string, billAmountPaise: number) {
  const plan = await getPatientBenefitPlan(patientId);
  const remaining = plan?.remainingCapPaise ?? 0;
  const employerCoveredPaise = Math.min(billAmountPaise, remaining);
  const patientPayablePaise = Math.max(0, billAmountPaise - employerCoveredPaise);
  return {
    billAmountPaise,
    employerCoveredPaise,
    patientPayablePaise,
    exhausted: remaining === 0,
  };
}

// ─── 3. Approved AYUSH Pilot & Refill Drafts (/refill-drafts) ────────────────

async function ensureAyushSeeded() {
  if (isProduction()) return;
  if ((await V4AyushItem.countDocuments()) > 0) return;
  await V4AyushItem.create([
    {
      code: "AYU-CHY-01",
      name: "Chyawanprash Standard (Sugar-Free Jar)",
      classicalReference: "Ayurvedic Pharmacopoeia — Classical Rasayana",
      packSize: "500 g",
      pricePaise: 32500,
      approvalStatus: "APPROVED",
    },
    {
      code: "AYU-ASH-02",
      name: "Ashwagandha Root Tablet 500mg",
      classicalReference: "Ayurvedic Formulary — Reviewed Batch",
      packSize: "60 tablets",
      pricePaise: 24000,
      approvalStatus: "APPROVED",
    },
    {
      code: "AYU-SUSP-99",
      name: "Unverified Herbal Syrup (Suspended Pilot SKU)",
      classicalReference: "Pending quality audit",
      packSize: "200 ml",
      pricePaise: 19000,
      approvalStatus: "SUSPENDED",
      suspensionReason: "Suspended from customer ordering pending statutory quality clearance.",
    },
  ]);
}

export async function listApprovedAyushItems() {
  requireV4Flag("FLAG_V4_AYUSH");
  await ensureAyushSeeded();
  // Return strictly APPROVED items; SUSPENDED/REJECTED SKUs stay excluded.
  const rows = await V4AyushItem.find({ approvalStatus: "APPROVED" }).sort({ name: 1 }).lean();
  return rows.map((r) => ({
    code: r.code,
    name: r.name,
    classicalReference: r.classicalReference,
    packSize: r.packSize,
    pricePaise: r.pricePaise,
    approvalStatus: r.approvalStatus,
  }));
}

export async function createVoiceRefillDraft(patientId: string, input: V4CreateRefillDraftInput) {
  requireV4Flag("FLAG_V4_REFILL_DRAFTS");
  const escaped = input.spokenText.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = await Medicine.find({
    status: "active",
    $or: [
      { name: { $regex: escaped, $options: "i" } },
      { genericName: { $regex: escaped, $options: "i" } },
    ],
  })
    .select("_id name packSize rxRequired")
    .limit(10)
    .lean();

  const candidates = matches.map((m) => ({
    medicineId: m._id.toString(),
    name: m.name,
    packSize: m.packSize ?? null,
    rxRequired: Boolean(m.rxRequired),
  }));

  const status =
    candidates.length === 0
      ? "BLOCKED"
      : candidates.length > 1
        ? "AMBIGUOUS_REQUIRES_SELECTION"
        : "PENDING_CONFIRMATION";

  const draft = await V4RefillDraft.create({
    patientId,
    sourceChannel: input.sourceChannel,
    spokenText: input.spokenText,
    status,
    ambiguousMatches: candidates,
    selectedMedicineId: null,
    selectedQuantity: null,
    revision: 1,
  });

  return {
    id: draft._id.toString(),
    sourceChannel: draft.sourceChannel,
    spokenText: draft.spokenText,
    status: draft.status,
    ambiguousMatches: draft.ambiguousMatches,
    revision: draft.revision,
    notice:
      "Voice refill drafts NEVER place orders automatically. Reauthentication, exact medicine & strength confirmation, and stock/DDI/Rx checks are mandatory before checkout.",
  };
}

export async function listRefillDrafts(patientId: string) {
  const rows = await V4RefillDraft.find({ patientId }).sort({ createdAt: -1 }).limit(20);
  return rows.map((d) => ({
    id: d._id.toString(),
    sourceChannel: d.sourceChannel,
    spokenText: d.spokenText,
    status: d.status,
    ambiguousMatches: d.ambiguousMatches,
    selectedMedicineId: d.selectedMedicineId,
    selectedQuantity: d.selectedQuantity,
    revision: d.revision,
  }));
}

export async function confirmRefillDraftToCheckout(
  patientId: string,
  draftId: string,
  input: V4ConfirmRefillDraftInput,
) {
  requireV4Flag("FLAG_V4_REFILL_DRAFTS");
  if (!mongoose.isValidObjectId(draftId)) throw new PortalError("NOT_FOUND", "Refill draft not found.");
  const draft = await V4RefillDraft.findOne({ _id: draftId, patientId });
  if (!draft) throw new PortalError("NOT_FOUND", "Refill draft not found.");
  if (draft.revision !== input.expectedRevision) {
    throw new PortalError("VERSION_CONFLICT", "Refill draft changed; refresh before confirming.");
  }

  // Ensure selected item is an active non-suspended catalog medicine, then run full V2 cart/stock/DDI checks.
  const store = await Pharmacy.findById(input.storeId).select("_id status");
  if (!store || store.status !== "active") {
    throw new PortalError("NOT_FOUND", "Selected pharmacy is not available.");
  }
  const cart = await validateCart({
    storeId: input.storeId,
    items: [{ medicineId: input.selectedMedicineId, quantity: input.quantity }],
  });

  draft.selectedMedicineId = input.selectedMedicineId;
  draft.selectedQuantity = input.quantity;
  draft.status = "CONFIRMED";
  draft.revision += 1;
  await draft.save();

  return {
    draftId: draft._id.toString(),
    status: draft.status,
    revision: draft.revision,
    cart,
  };
}
