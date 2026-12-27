// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { v3Api } from "./v3";
import { tokenStorage } from "./client";
import { v2TokenStorage } from "./v2";
import { useAccessibilityStore } from "@/store/accessibility.store";

describe("V3 client API & accessibility preferences", () => {
  afterEach(() => {
    tokenStorage.clearToken();
    v2TokenStorage.clearToken();
    useAccessibilityStore.getState().resetPreferences();
    vi.restoreAllMocks();
  });

  it("attaches active token and Idempotency-Key on consultation booking", async () => {
    tokenStorage.setToken("v1-cust-token");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          consultation: {
            id: "64b7f1c2a1d3e4f5a6b7c801",
            status: "CONFIRMED",
          },
          replayed: false,
        }),
        { status: 201 },
      ),
    );

    await v3Api.bookConsultation({
      doctorId: "64b7f1c2a1d3e4f5a6b7c802",
      slotStart: "2026-12-26T16:00:00.000Z",
      locale: "en",
      chiefConcern: "Fever guidance",
      consentAccepted: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("/api/v3/customer/consultations");
    const headers = init?.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer v1-cust-token");
    expect(headers.get("Idempotency-Key")).toBeTruthy();
  });

  it("persists elderly mode preferences cleanly without clinical data", () => {
    const store = useAccessibilityStore.getState();
    store.setPreferences({ elderlyMode: true, preferredLanguage: "hi" });
    const updated = useAccessibilityStore.getState();
    expect(updated.elderlyMode).toBe(true);
    expect(updated.preferredLanguage).toBe("hi");
    expect(document.documentElement.classList.contains("elderly-mode")).toBe(true);
    expect(Object.keys(updated)).not.toContain("prescriptions");
    expect(Object.keys(updated)).not.toContain("abhaId");
  });
});
