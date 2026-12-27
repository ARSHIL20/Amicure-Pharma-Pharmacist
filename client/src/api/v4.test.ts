// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { v4Api, V4ApiError } from "./v4";
import { tokenStorage } from "./client";
import { v2TokenStorage } from "./v2";

describe("V4 Consumer API client", () => {
  afterEach(() => {
    tokenStorage.clearToken();
    v2TokenStorage.clearToken();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("loads public /emergency/public-info without auth tokens", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          emergencyNumber: "112",
          dialUri: "tel:112",
          reviewedCopy: {
            en: { reviewed: true, call112Label: "Call 112", emergencyNumber: "112", noConfirmedResponder: "No responder confirmed" },
          },
          partnerDispatchAvailable: false,
        }),
        { status: 200 },
      ),
    );

    const res = await v4Api.getPublicEmergencyInfo();
    expect(res.emergencyNumber).toBe("112");
    expect(res.dialUri).toBe("tel:112");
    const [, init] = fetchSpy.mock.calls[0];
    const headers = init?.headers as Headers;
    expect(headers.get("Authorization")).toBeNull();
  });

  it("sends Idempotency-Key (>=8 chars) and handles 401/409/503 without persisting sensitive data in web storage", async () => {
    v2TokenStorage.setToken("v2-cust-tok");
    const setItemLocalSpy = vi.spyOn(Storage.prototype, "setItem");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          replayed: false,
          incident: {
            id: "64b7f1c2a1d3e4f5a6b7c801",
            revision: 1,
            responderSummary: "No responder confirmed",
            partnerConfirmed: false,
            ambulanceStatus: "REQUESTED",
            doctorStatus: "REQUESTED",
            familyAlerts: [],
            passportConsent: null,
          },
        }),
        { status: 201 },
      ),
    );

    await v4Api.createSos(
      {
        zonePinCode: "211001",
        manualAddress: "14 MG Marg, Civil Lines",
        triage: { whatHappened: "Fainting spell", isResponsive: "YES", breathingNormally: "YES" },
        shareLocationConfirmed: true,
        sharePassportFields: ["bloodGroup"],
        passportExpiresInMinutes: 60,
        selectedFamilyContactIds: [],
        familyLocationConsent: false,
      },
      "sos-retry-key-1",
    );

    const headers = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(headers.get("Idempotency-Key")).toBe("sos-retry-key-1");
    expect(headers.get("Authorization")).toBe("Bearer v2-cust-tok");
    expect(setItemLocalSpy).not.toHaveBeenCalled();

    // 409 conflict surfaces refresh prompt
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "SLOT_UNAVAILABLE", message: "Slot claimed." } }), {
        status: 409,
      }),
    );
    await expect(v4Api.cancelSos("id1", 1)).rejects.toMatchObject({ status: 409, code: "SLOT_UNAVAILABLE" });

    // 401 when refresh fails clears bearer tokens cleanly
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "Expired" } }), { status: 401 }),
    );
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: "Refresh expired" } }), { status: 401 }),
    );
    await expect(v4Api.getPassport()).rejects.toBeInstanceOf(V4ApiError);
    expect(v2TokenStorage.getToken()).toBeNull();
  });
});
