import { describe, expect, it } from "vitest";
import {
  DEFAULT_V4_CONSUMER_FLAGS,
  V4_CONTRACT_VERSION,
  V4_EMERGENCY_NUMBER,
  V4ConfirmRefillDraftInputSchema,
  V4EligibilityCheckInputSchema,
  V4SosCreateInputSchema,
} from "./index";

describe("V4 shared contracts", () => {
  it("defaults every V4 external pilot flag to OFF and preserves 112 constant", () => {
    expect(V4_CONTRACT_VERSION).toBe("v4-consumer-local-0.1");
    expect(V4_EMERGENCY_NUMBER).toBe("112");
    for (const value of Object.values(DEFAULT_V4_CONSUMER_FLAGS)) {
      expect(value).toBe(false);
    }
  });

  it("enforces explicit confirmation for SOS location, insurance eligibility, and refill reauth", () => {
    expect(
      V4SosCreateInputSchema.safeParse({
        zonePinCode: "211001",
        manualAddress: "Civil Lines",
        shareLocationConfirmed: false,
      }).success,
    ).toBe(false);

    expect(
      V4EligibilityCheckInputSchema.safeParse({
        memberIdentifier: "ABPMJAY1234",
        eligibilityConsentAccepted: false,
      }).success,
    ).toBe(false);

    expect(
      V4ConfirmRefillDraftInputSchema.safeParse({
        expectedRevision: 1,
        reauthenticated: false,
        selectedMedicineId: "64b7f1c2a1d3e4f5a6b7c801",
        quantity: 1,
        storeId: "64b7f1c2a1d3e4f5a6b7c802",
      }).success,
    ).toBe(false);
  });
});
