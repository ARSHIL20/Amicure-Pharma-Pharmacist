import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Express } from "express";
import type { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../../../../app";
import { signPortalAccessToken } from "../../../../config/auth";
import { clearDatabase, startInMemoryMongo, stopInMemoryMongo } from "../../../../test-utils/mongo";
import { Inventory } from "../../../inventory/model";
import { Medicine } from "../../../medicines/model";
import { Pharmacy } from "../../../pharmacies/model";
import { User } from "../../../users/model";
import { V3HealthRecord, V3Prescription } from "../../../v3/customer/models";
import { signPrivateDownloadToken } from "../../../../providers/v3/adapters";
import { V4LogisticsTask } from "../../rider/v4-tasks.service";
import { updateClaimPartnerDecision } from "./benefits.service";
import { V4BenefitPlan } from "./models";
import {
  applyDonationNgoCallback,
  completeVisitWithPharmacistRx,
  publishLabReport,
  reviewDonationScreening,
} from "./services.service";
import { applyPartnerDispatchUpdate, readResponderScopedPassport } from "./sos.service";

let mongo: MongoMemoryServer | undefined;
let app: Express;

const V4_ENV_KEYS = [
  "V4_ENABLE_ALL_SIMULATIONS",
  "V4_PRODUCTION_PARTNERS_VERIFIED",
  "FLAG_V4_SOS",
  "FLAG_V4_VISITS",
  "FLAG_V4_LABS",
  "FLAG_V4_DONATIONS",
  "FLAG_V4_INSURANCE",
  "FLAG_V4_BENEFITS",
  "FLAG_V4_AYUSH",
  "FLAG_V4_REFILL_DRAFTS",
] as const;

const JPEG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(1400, 0x42),
]);
const JPEG_BASE64 = JPEG_BYTES.toString("base64");

function resetV4Env() {
  for (const key of V4_ENV_KEYS) {
    delete process.env[key];
  }
  delete process.env.PORTAL_MODE;
  delete process.env.PORTAL_HOST_MAP;
}

function customerToken(customerId: string): string {
  process.env.V2_JWT_KEY_CUSTOMER = "v4-customer-test-secret-0000000000000000";
  process.env.V2_JWT_KID_CUSTOMER = "cust-v4-1";
  return signPortalAccessToken({
    portal: "customer",
    userId: customerId,
    role: "customer",
    sessionId: new mongoose.Types.ObjectId().toString(),
  }).token;
}

async function v1StaffToken(role: "pharmacist" | "admin"): Promise<string> {
  process.env.JWT_SECRET = "v1-test-jwt-secret";
  const u = await User.create({
    phone: `+9198765439${role === "pharmacist" ? "01" : "02"}`,
    role,
    status: "active",
  });
  return jwt.sign({ sub: u._id.toString(), role }, process.env.JWT_SECRET, { expiresIn: "15m" });
}

function custGet(path: string, host = "localhost:5173") {
  return request(app).get(path).set("Host", host);
}

function custPost(path: string, host = "localhost:5173") {
  return request(app).post(path).set("Host", host);
}

function custPut(path: string, host = "localhost:5173") {
  return request(app).put(path).set("Host", host);
}

describe("V4 Consumer Portal API (/api/v2/customer/v4)", () => {
  beforeAll(async () => {
    mongo = await startInMemoryMongo();
    app = createApp();
  });

  beforeEach(() => {
    resetV4Env();
  });

  afterEach(async () => {
    resetV4Env();
    process.env.NODE_ENV = "test";
    await clearDatabase();
  });

  afterAll(async () => {
    await stopInMemoryMongo(mongo);
  });

  async function seedCatalogAndPharmacy() {
    await Pharmacy.init();
    const med1 = await Medicine.create({
      name: "Paracetamol 500mg",
      genericName: "Paracetamol",
      composition: ["Paracetamol 500mg"],
      packSize: "10 tablets",
      mrp: 45,
      sellingPrice: 40,
      rxRequired: false,
      status: "active",
    });
    const med2 = await Medicine.create({
      name: "Paracetamol 650mg",
      genericName: "Paracetamol",
      composition: ["Paracetamol 650mg"],
      packSize: "15 tablets",
      mrp: 60,
      sellingPrice: 55,
      rxRequired: false,
      status: "active",
    });
    const pharmacy = await Pharmacy.create({
      name: "Prayagraj V4 Test Pharmacy",
      licenseNumber: "UP-PRY-V4-01",
      contactNumber: "9876543222",
      address: { street: "Civil Lines", city: "Prayagraj", state: "UP", zipCode: "211001" },
      location: { type: "Point", coordinates: [81.8463, 25.4358] },
      status: "active",
    });
    await Inventory.create([
      {
        pharmacyId: pharmacy._id,
        medicineId: med1._id,
        stockQuantity: 30,
        reservedQuantity: 0,
        price: 40,
        status: "in_stock",
      },
      {
        pharmacyId: pharmacy._id,
        medicineId: med2._id,
        stockQuantity: 25,
        reservedQuantity: 0,
        price: 55,
        status: "in_stock",
      },
    ]);
    return { med1, med2, pharmacy };
  }

  it("keeps V4 pilots disabled by default while /emergency/public-info remains anonymously available with 112", async () => {
    const publicInfo = await custGet("/api/v2/customer/v4/emergency/public-info");
    expect(publicInfo.status).toBe(200);
    expect(publicInfo.body.emergencyNumber).toBe("112");
    expect(publicInfo.body.dialUri).toBe("tel:112");
    expect(publicInfo.body.partnerDispatchAvailable).toBe(false);

    const contract = await custGet("/api/v2/customer/v4/contract");
    expect(contract.status).toBe(200);
    expect(contract.body.emergencyNumber).toBe("112");
    expect(contract.body.features.every((f: { enabled: boolean; mode: string }) => !f.enabled && f.mode === "disabled")).toBe(true);

    const patientId = new mongoose.Types.ObjectId().toString();
    const token = customerToken(patientId);

    const sosDisabled = await custPost("/api/v2/customer/v4/sos")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "sos-off-1")
      .send({
        zonePinCode: "211001",
        manualAddress: "14 MG Marg, Civil Lines, Prayagraj",
        shareLocationConfirmed: true,
      });
    expect(sosDisabled.status).toBe(403);
    expect(sosDisabled.body.error.code).toBe("FLAG_DISABLED");

    // In NODE_ENV=production, local simulation env var alone cannot activate pilots.
    process.env.NODE_ENV = "production";
    process.env.PORTAL_MODE = "customer";
    process.env.PORTAL_HOST_MAP = JSON.stringify({ "localhost:5173": "customer" });
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";
    const prodContract = await custGet("/api/v2/customer/v4/contract");
    expect(prodContract.status).toBe(200);
    expect(prodContract.body.features.every((f: { enabled: boolean }) => !f.enabled)).toBe(true);
  });

  it("enforces strict customer authentication, portal isolation, and role checks", async () => {
    const unauth = await custGet("/api/v2/customer/v4/passport");
    expect(unauth.status).toBe(401);

    const pharmacistTok = await v1StaffToken("pharmacist");
    const forbiddenRole = await custGet("/api/v2/customer/v4/passport")
      .set("Authorization", `Bearer ${pharmacistTok}`);
    expect(forbiddenRole.status).toBe(403);

    const patientId = new mongoose.Types.ObjectId().toString();
    const custTok = customerToken(patientId);
    const wrongPortal = await custGet("/api/v2/customer/v4/passport", "localhost:5174")
      .set("Authorization", `Bearer ${custTok}`);
    expect(wrongPortal.status).toBe(403);
    expect(wrongPortal.body.error.code).toBe("PORTAL_MISMATCH");
  });

  it("runs Emergency SOS idempotently, preserves honest 'No responder confirmed', decouples family from passport, and enforces scoped passport revoke + expectedRevision cancel", async () => {
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";
    const patientId = new mongoose.Types.ObjectId().toString();
    const token = customerToken(patientId);

    const savePassport = await custPut("/api/v2/customer/v4/passport")
      .set("Authorization", `Bearer ${token}`)
      .send({
        bloodGroup: { value: "O+", source: "PATIENT_ENTERED", unknown: false },
        allergies: [
          { label: "Penicillin", source: "PATIENT_ENTERED", updatedAt: "2026-12-01", unknown: false },
        ],
        currentMedicines: [
          { label: "Metformin 500mg", source: "VERIFIED_RECORD", updatedAt: "2026-12-10", unknown: false },
        ],
        familyContacts: [
          { contactId: "fam-1", name: "Ramesh Verma", relation: "Father", maskedPhone: "******4310" },
        ],
      });
    expect(savePassport.status).toBe(200);
    expect(savePassport.body.passport.bloodGroup.value).toBe("O+");

    // Out-of-zone PIN rejected
    const outOfZone = await custPost("/api/v2/customer/v4/sos")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "sos-oov-1")
      .send({
        zonePinCode: "560001",
        manualAddress: "Indiranagar, Bengaluru",
        shareLocationConfirmed: true,
      });
    expect(outOfZone.status).toBe(403);

    const sosPayload = {
      zonePinCode: "211001",
      manualAddress: "24 Thornhill Road, Civil Lines",
      landmark: "Opposite Park Gate",
      triage: {
        whatHappened: "Severe dizziness and shortness of breath",
        isResponsive: "YES",
        breathingNormally: "NO",
      },
      shareLocationConfirmed: true,
      sharePassportFields: ["bloodGroup", "allergies"],
      passportExpiresInMinutes: 60,
      selectedFamilyContactIds: ["fam-1"],
      familyLocationConsent: true,
    };

    const createRes = await custPost("/api/v2/customer/v4/sos")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "sos-idem-1")
      .send(sosPayload);
    expect(createRes.status).toBe(201);
    expect(createRes.body.replayed).toBe(false);
    expect(createRes.body.incident.responderSummary).toBe("No responder confirmed");
    expect(createRes.body.incident.partnerConfirmed).toBe(false);
    expect(createRes.body.incident.familyAlerts).toHaveLength(1);
    expect(createRes.body.incident.familyAlerts[0].passportAttached).toBe(false);
    expect(createRes.body.incident.passportConsent.state).toBe("ACTIVE");

    // Duplicate retry after timeout recovers exact same incident without double dispatch
    const replayRes = await custPost("/api/v2/customer/v4/sos")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "sos-idem-1")
      .send(sosPayload);
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.replayed).toBe(true);
    expect(replayRes.body.incident.id).toBe(createRes.body.incident.id);

    const incidentId = createRes.body.incident.id as string;
    const consentId = createRes.body.incident.passportConsent.consentId as string;

    // Partner update: ambulance EN_ROUTE while doctor FAILS & family alert FAILS independently
    const partialUpdate = await applyPartnerDispatchUpdate({
      patientId,
      incidentId,
      ambulanceStatus: "EN_ROUTE",
      doctorStatus: "FAILED",
      ambulanceDetail: "Ambulance AMB-214 en route (ETA 9 min)",
      doctorDetail: "No standby doctor available",
      familyAlertFailureContactId: "fam-1",
    });
    expect(partialUpdate.partnerConfirmed).toBe(true);
    expect(partialUpdate.ambulanceStatus).toBe("EN_ROUTE");
    expect(partialUpdate.doctorStatus).toBe("FAILED");
    expect(partialUpdate.familyAlerts[0].status).toBe("FAILED");

    // Scoped responder read works while active, stops cleanly after revoke
    const scoped = await readResponderScopedPassport(patientId, consentId, "AMB-214");
    expect(scoped.bloodGroup).toBeTruthy();
    expect(scoped.allergies).toBeTruthy();
    expect(scoped.currentMedicines).toBeUndefined();

    const revokeRes = await custPost(`/api/v2/customer/v4/passport/consents/${consentId}/revoke`)
      .set("Authorization", `Bearer ${token}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.state).toBe("REVOKED");

    await expect(readResponderScopedPassport(patientId, consentId, "AMB-214")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    // Stale expectedRevision returns 409; current revision cancels cleanly with 112 notice
    const staleCancel = await custPost(`/api/v2/customer/v4/sos/${incidentId}/cancel`)
      .set("Authorization", `Bearer ${token}`)
      .send({ expectedRevision: 1 });
    expect(staleCancel.status).toBe(409);

    const validCancel = await custPost(`/api/v2/customer/v4/sos/${incidentId}/cancel`)
      .set("Authorization", `Bearer ${token}`)
      .send({ expectedRevision: partialUpdate.revision });
    expect(validCancel.status).toBe(200);
    expect(validCancel.body.incident.cancelRequested).toBe(true);
    expect(validCancel.body.incident.cancelNotice).toContain("112");
  });

  it("handles doctor home visit slot races atomically, refunds cancellations, and routes visit e-prescriptions to V3 pharmacist review", async () => {
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";
    const patientA = new mongoose.Types.ObjectId().toString();
    const patientB = new mongoose.Types.ObjectId().toString();
    const tokenA = customerToken(patientA);
    const tokenB = customerToken(patientB);

    const slotsRes = await custGet("/api/v2/customer/v4/visits/slots")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(slotsRes.status).toBe(200);
    const immediateSlot = slotsRes.body.data.find((s: { mode: string }) => s.mode === "IMMEDIATE");
    expect(immediateSlot).toBeTruthy();
    expect(immediateSlot.etaTargetMinutes).toBe(60);

    // Out-of-zone PIN rejected
    const outZone = await custPost("/api/v2/customer/v4/visits")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "vis-oov-001")
      .send({
        doctorId: immediateSlot.doctorId,
        slotId: immediateSlot.slotId,
        mode: "IMMEDIATE",
        zonePinCode: "110001",
        addressLine: "Connaught Place",
        chiefConcern: "Fever since yesterday",
      });
    expect(outZone.status).toBe(403);

    // Concurrent race on exact same slot: strictly 1 wins, 1 receives 409 SLOT_UNAVAILABLE
    const [raceA, raceB] = await Promise.all([
      custPost("/api/v2/customer/v4/visits")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("Idempotency-Key", "vis-race-a")
        .send({
          doctorId: immediateSlot.doctorId,
          slotId: immediateSlot.slotId,
          mode: "IMMEDIATE",
          zonePinCode: "211001",
          addressLine: "18 Elgin Road, Civil Lines",
          chiefConcern: "High fever",
        }),
      custPost("/api/v2/customer/v4/visits")
        .set("Authorization", `Bearer ${tokenB}`)
        .set("Idempotency-Key", "vis-race-b")
        .send({
          doctorId: immediateSlot.doctorId,
          slotId: immediateSlot.slotId,
          mode: "IMMEDIATE",
          zonePinCode: "211001",
          addressLine: "9 Hastings Road, Civil Lines",
          chiefConcern: "Chest tightness",
        }),
    ]);

    const statuses = [raceA.status, raceB.status].sort();
    expect(statuses).toEqual([201, 409]);
    const winner = raceA.status === 201 ? raceA : raceB;
    const winnerToken = raceA.status === 201 ? tokenA : tokenB;
    const winnerId = raceA.status === 201 ? patientA : patientB;

    // Cancel refunds fee & frees slot, or test e-prescription handoff on scheduled slot
    const scheduledSlot = slotsRes.body.data.find((s: { mode: string }) => s.mode === "SCHEDULED");
    const bookedSched = await custPost("/api/v2/customer/v4/visits")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "vis-sched-1")
      .send({
        doctorId: scheduledSlot.doctorId,
        slotId: scheduledSlot.slotId,
        mode: "SCHEDULED",
        zonePinCode: "211001",
        addressLine: "18 Elgin Road, Civil Lines",
        chiefConcern: "Joint stiffness follow-up",
      });
    expect(bookedSched.status).toBe(201);

    const cancelled = await custPost(`/api/v2/customer/v4/visits/${bookedSched.body.visit.id}/cancel`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ expectedRevision: 1, reason: "Patient recovered" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.visit.status).toBe("REFUNDED");
    expect(cancelled.body.visit.refundPaise).toBe(scheduledSlot.feePaise);

    // Completed visit e-prescription enters V3 pharmacist review queue directly
    const completed = await completeVisitWithPharmacistRx({
      patientId: winnerId,
      visitId: winner.body.visit.id,
      itemsSummary: "Paracetamol 650mg SOS 1 tab",
    });
    expect(completed.linkedV3PrescriptionId).toBeTruthy();

    const v3Rx = await V3Prescription.findById(completed.linkedV3PrescriptionId).lean();
    expect(v3Rx).toBeTruthy();
    expect(v3Rx!.sourceType).toBe("doctor_eprescription");
    expect(v3Rx!.revisions[0].reviewStatus).toBe("PENDING_REVIEW");

    const listWinner = await custGet("/api/v2/customer/v4/visits")
      .set("Authorization", `Bearer ${winnerToken}`);
    expect(listWinner.status).toBe(200);
    expect(listWinner.body.data.some((v: { status: string }) => v.status === "COMPLETED")).toBe(true);
  });

  it("supports home lab bookings, Rider LAB_COURIER task handoff, authorized short-lived report download, and explicit save-to-history", async () => {
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";
    const patientA = new mongoose.Types.ObjectId().toString();
    const patientB = new mongoose.Types.ObjectId().toString();
    const tokenA = customerToken(patientA);
    const tokenB = customerToken(patientB);

    const bookingRes = await custPost("/api/v2/customer/v4/lab-bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Idempotency-Key", "lab-book-001")
      .send({
        testCode: "CBC-BASIC",
        slotWindow: "Tomorrow 07:00-09:00 IST",
        zonePinCode: "211001",
        collectionAddress: "32 Tashkent Marg, Civil Lines",
      });
    expect(bookingRes.status).toBe(201);
    const bookingId = bookingRes.body.booking.id as string;
    const riderTask = await V4LogisticsTask.findById(bookingRes.body.booking.logisticsTaskId).lean();
    expect(riderTask?.taskType).toBe("LAB_COURIER");

    await publishLabReport({
      patientId: patientA,
      bookingId,
      reportSummary: "Haemoglobin 13.8 g/dL, WBC 6400/mcL (within normal range)",
    });

    const linkRes = await custGet(`/api/v2/customer/v4/lab-bookings/${bookingId}/report-link`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(linkRes.status).toBe(200);
    const downloadPath = linkRes.body.downloadPath as string;

    const reportRes = await custGet(downloadPath)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.headers["cache-control"]).toContain("no-store");

    // Cross-patient access blocked & expired token blocked
    const crossPatient = await custGet(downloadPath)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(crossPatient.status).toBe(403);

    const expiredToken = signPrivateDownloadToken(new mongoose.Types.ObjectId().toString(), patientA, -10);
    const expiredRes = await custGet(
      `/api/v2/customer/v4/lab-bookings/${bookingId}/report?token=${encodeURIComponent(expiredToken)}`,
    )
      .set("Authorization", `Bearer ${tokenA}`);
    expect(expiredRes.status).toBe(403);

    // Save to V3 Health History explicitly
    const saveHist = await custPost(`/api/v2/customer/v4/lab-bookings/${bookingId}/save-to-history`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(saveHist.status).toBe(200);
    const savedRec = await V3HealthRecord.findById(saveHist.body.recordId).lean();
    expect(savedRec?.title).toContain("Complete Blood Count");
  });

  it("quarantines unsealed/expired medicine donations, handles NGO pickup + idempotent custody callbacks, and enforces non-tax rules", async () => {
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";
    const patientId = new mongoose.Types.ObjectId().toString();
    const token = customerToken(patientId);

    const unsealed = await custPost("/api/v2/customer/v4/donations")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "don-bad-1")
      .send({
        medicineName: "Amoxicillin 500mg",
        packDescription: "1 strip x 10 caps",
        batchNumber: "AMX-09",
        expiryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
        quantity: 2,
        sealIntact: false,
        storageDeclaration: "Stored at room temperature",
        piiRemovedConfirmed: true,
      });
    expect(unsealed.status).toBe(201);
    expect(unsealed.body.donation.status).toBe("REJECTED");
    expect(unsealed.body.donation.rejectionReason).toContain("quarantined");
    expect(unsealed.body.donation.taxEligible).toBe(false);

    const expired = await custPost("/api/v2/customer/v4/donations")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "don-bad-2")
      .send({
        medicineName: "Vitamin D3 60k",
        packDescription: "1 box x 4 sachets",
        batchNumber: "VD-01",
        expiryDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        quantity: 1,
        sealIntact: true,
        storageDeclaration: "Stored dry below 25C",
      });
    expect(expired.status).toBe(201);
    expect(expired.body.donation.status).toBe("REJECTED");

    const valid = await custPost("/api/v2/customer/v4/donations")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "don-ok-1")
      .send({
        medicineName: "Metformin 500mg SR",
        packDescription: "Sealed box x 30 tabs",
        batchNumber: "MET-402",
        expiryDate: new Date(Date.now() + 240 * 24 * 60 * 60 * 1000).toISOString(),
        quantity: 3,
        sealIntact: true,
        storageDeclaration: "Stored sealed in original carton under 25C, no patient label",
        piiRemovedConfirmed: true,
        labelFileName: "seal-check.jpg",
        labelMimeType: "image/jpeg",
        labelContentBase64: JPEG_BASE64,
      });
    expect(valid.status).toBe(201);
    expect(valid.body.donation.status).toBe("SCREENING");

    const donationId = valid.body.donation.id as string;
    await reviewDonationScreening({ patientId, donationId, decision: "APPROVED" });

    const pickup = await custPost(`/api/v2/customer/v4/donations/${donationId}/schedule-pickup`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        expectedRevision: 2,
        ngoPartnerName: "Prayagraj Community Care Dispensary",
        pickupAddress: "12 Muir Road, Civil Lines",
        pickupWindow: "Saturday 10:00-12:00 IST",
      });
    expect(pickup.status).toBe(200);
    expect(pickup.body.donation.status).toBe("PICKUP_SCHEDULED");
    const ngoTask = await V4LogisticsTask.findById(pickup.body.donation.logisticsTaskId).lean();
    expect(ngoTask?.taskType).toBe("NGO_PICKUP");

    // Repeated NGO custody callbacks produce strictly one non-tax acknowledgement
    const cb1 = await applyDonationNgoCallback({
      patientId,
      donationId,
      callbackKey: "ngo-accept-key-1",
      stage: "ACCEPTED",
    });
    const cb2 = await applyDonationNgoCallback({
      patientId,
      donationId,
      callbackKey: "ngo-accept-key-1",
      stage: "ACCEPTED",
    });
    expect(cb1.replayed).toBe(false);
    expect(cb2.replayed).toBe(true);
    expect(cb1.donation.acknowledgementId).toMatch(/^NONTAX-/);
    expect(cb1.donation.taxEligible).toBe(false);
    expect(cb2.donation.acknowledgementId).toBe(cb1.donation.acknowledgementId);
  });

  it("handles insurance eligibility, claim resubmission concurrency, exhausted employer benefits, approved AYUSH exclusion, and ambiguous voice refill reauth", async () => {
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";
    const { med1, pharmacy } = await seedCatalogAndPharmacy();
    const patientId = new mongoose.Types.ObjectId().toString();
    const token = customerToken(patientId);

    const eligOk = await custPost("/api/v2/customer/v4/eligibility/check")
      .set("Authorization", `Bearer ${token}`)
      .send({ memberIdentifier: "PMJAY-981234", eligibilityConsentAccepted: true });
    expect(eligOk.status).toBe(201);
    expect(eligOk.body.check.outcome).toBe("ELIGIBLE");
    expect(eligOk.body.check.maskedMemberId).toBe("****-****-1234");

    const eligIncon = await custPost("/api/v2/customer/v4/eligibility/check")
      .set("Authorization", `Bearer ${token}`)
      .send({ memberIdentifier: "INCON-7712", eligibilityConsentAccepted: true });
    expect(eligIncon.body.check.outcome).toBe("INCONCLUSIVE");

    const eligNone = await custPost("/api/v2/customer/v4/eligibility/check")
      .set("Authorization", `Bearer ${token}`)
      .send({ memberIdentifier: "NONE-0099", eligibilityConsentAccepted: true });
    expect(eligNone.body.check.outcome).toBe("NOT_ELIGIBLE");

    const blockedClaim = await custPost("/api/v2/customer/v4/claims")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "clm-fail-1")
      .send({
        eligibilityCheckId: eligNone.body.check.id,
        amountPaise: 50000,
        evidenceRecordIds: [new mongoose.Types.ObjectId().toString()],
        notes: "Attempt claim on non-eligible member",
      });
    expect(blockedClaim.status).toBe(409);

    const evId1 = new mongoose.Types.ObjectId().toString();
    const evId2 = new mongoose.Types.ObjectId().toString();
    const claimRes = await custPost("/api/v2/customer/v4/claims")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "clm-ok-1")
      .send({
        eligibilityCheckId: eligOk.body.check.id,
        amountPaise: 120000,
        evidenceRecordIds: [evId1],
        notes: "Diagnostics + OPD medicine bill",
      });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.claim.id as string;

    await updateClaimPartnerDecision({
      patientId,
      claimId,
      status: "NEEDS_INFO",
      promptOrReason: "Attach itemized GST pharmacy bill",
    });

    const staleResubmit = await custPost(`/api/v2/customer/v4/claims/${claimId}/resubmit`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        expectedRevision: 1,
        additionalEvidenceRecordIds: [evId2],
        responseNote: "Uploaded itemized invoice",
      });
    expect(staleResubmit.status).toBe(409);

    const okResubmit = await custPost(`/api/v2/customer/v4/claims/${claimId}/resubmit`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        expectedRevision: 2,
        additionalEvidenceRecordIds: [evId2],
        responseNote: "Uploaded itemized invoice",
      });
    expect(okResubmit.status).toBe(200);
    expect(okResubmit.body.claim.evidenceRecordIds).toEqual([evId1, evId2]);

    // Employer benefit exhausted fallback: full bill falls back to patientPayablePaise
    await V4BenefitPlan.create({
      patientId,
      employerLabel: "ABC Textiles Ltd",
      planName: "Annual OPD Cap",
      annualCapPaise: 100000,
      usedPaise: 100000,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    const copay = await custPost("/api/v2/customer/v4/benefits/preview")
      .set("Authorization", `Bearer ${token}`)
      .send({ billAmountPaise: 45000 });
    expect(copay.status).toBe(200);
    expect(copay.body.preview.exhausted).toBe(true);
    expect(copay.body.preview.employerCoveredPaise).toBe(0);
    expect(copay.body.preview.patientPayablePaise).toBe(45000);

    // Approved AYUSH excludes suspended items
    const ayush = await custGet("/api/v2/customer/v4/ayush")
      .set("Authorization", `Bearer ${token}`);
    expect(ayush.status).toBe(200);
    expect(ayush.body.data.every((item: { approvalStatus: string }) => item.approvalStatus === "APPROVED")).toBe(true);
    expect(ayush.body.data.some((item: { code: string }) => item.code === "AYU-SUSP-99")).toBe(false);

    // Ambiguous voice refill draft requires selection + reauthentication before validating cart
    const draft = await custPost("/api/v2/customer/v4/refill-drafts")
      .set("Authorization", `Bearer ${token}`)
      .send({ sourceChannel: "ALEXA_LINKED", spokenText: "Paracetamol" });
    expect(draft.status).toBe(201);
    expect(draft.body.draft.status).toBe("AMBIGUOUS_REQUIRES_SELECTION");
    expect(draft.body.draft.ambiguousMatches.length).toBeGreaterThanOrEqual(2);

    const noReauth = await custPost(`/api/v2/customer/v4/refill-drafts/${draft.body.draft.id}/confirm`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        expectedRevision: 1,
        reauthenticated: false,
        selectedMedicineId: med1._id.toString(),
        quantity: 2,
        storeId: pharmacy._id.toString(),
      });
    expect(noReauth.status).toBe(400);

    const confirmed = await custPost(`/api/v2/customer/v4/refill-drafts/${draft.body.draft.id}/confirm`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        expectedRevision: 1,
        reauthenticated: true,
        selectedMedicineId: med1._id.toString(),
        quantity: 2,
        storeId: pharmacy._id.toString(),
      });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.status).toBe("CONFIRMED");
    expect(confirmed.body.cart.orderable).toBe(true);
  });
});
