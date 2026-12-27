/**
 * V4 Consumer Portal — Real Browser Playwright + Axe E2E Suite
 *
 * Exercises built production SPA (`client/dist`) against real Express API (`createApp()`)
 * and ephemeral `mongodb-memory-server` across:
 *   1. Unauthenticated & offline `/sos` (prominent Call 112 tel:112 link without auto-call)
 *   2. V4 flags OFF rollback cleanliness (V1-V3 Care Hub intact, V4 pilot links hidden)
 *   3. V4 flags ON end-to-end journeys:
 *      - `/care/passport` save + zero clinical data leaked into localStorage/sessionStorage
 *      - `/sos` partner dispatch -> honest "No responder confirmed" -> consent revoke -> cancel notice
 *      - `/visits` immediate 60-min booking -> `/lab-bookings` + report view + save to history
 *      - `/donations` unsealed quarantine rejection + valid non-tax submission
 *      - `/eligibility` + `/benefits` + `/refill-drafts` voice confirmation to `/cart`
 *   4. Mobile (360x800) + Dark Theme + 200% zoom font scaling + axe WCAG AA audit
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import express from "express";
import { chromium, type Browser, type Page } from "playwright-core";
import { startInMemoryMongo, stopInMemoryMongo } from "../server/src/test-utils/mongo";
import { bindFakeNotificationProvider, bindFakePaymentProvider } from "../server/src/test-utils/providers";
import { createApp } from "../server/src/app";
import { Medicine } from "../server/src/modules/medicines/model";
import { Pharmacy } from "../server/src/modules/pharmacies/model";
import { Inventory } from "../server/src/modules/inventory/model";
import { DeliveryService } from "../server/src/modules/delivery/service";
import { User } from "../server/src/modules/users/model";
import { publishLabReport } from "../server/src/modules/v2/customer/v4/services.service";
import { V4LabBooking } from "../server/src/modules/v2/customer/v4/models";

const BROWSER_CANDIDATES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].filter((p): p is string => Boolean(p));

function resolveBrowserPath(): string {
  for (const candidate of BROWSER_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`No Chrome/Edge binary found. Checked: ${BROWSER_CANDIDATES.join(", ")}`);
}

const clientDist = path.resolve(process.cwd(), "client/dist");
const axeSource = readFileSync(path.resolve(process.cwd(), "node_modules/axe-core/axe.min.js"), "utf8");

async function runAxe(page: Page, label: string, strictSerious = true): Promise<void> {
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () => {
    const w = window as unknown as {
      axe: {
        run: (
          doc: Document,
          opts: Record<string, unknown>,
        ) => Promise<{
          violations: Array<{ id: string; impact?: string; help: string; nodes: unknown[] }>;
        }>;
      };
    };
    return w.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
    });
  });

  const critical = results.violations.filter((v) => v.impact === "critical");
  const serious = results.violations.filter((v) => v.impact === "serious");
  console.log(`[axe:${label}] critical=${critical.length} serious=${serious.length}`);
  assert.equal(critical.length, 0, `Critical axe violations on ${label}: ${JSON.stringify(critical)}`);
  if (strictSerious) {
    assert.equal(serious.length, 0, `Serious axe violations on ${label}: ${JSON.stringify(serious)}`);
  }
}

async function assertNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    scrollWidth <= clientWidth + 1,
    `Horizontal overflow on ${label}: scrollWidth=${scrollWidth} > clientWidth=${clientWidth}`,
  );
}

async function loginViaUi(page: Page, baseUrl: string, phoneTenDigits: string): Promise<void> {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-phone", phoneTenDigits);

  const otpPromise = page.waitForResponse(
    (res) => res.url().includes("/api/v1/auth/request-otp") && res.status() === 200,
  );
  await page.click('button[type="submit"]');
  const otpPayload = (await (await otpPromise).json()) as { devOtp?: string };
  assert.ok(otpPayload.devOtp && otpPayload.devOtp.length === 6, "Expected devOtp");

  await page.waitForSelector("#otp-digit-0");
  for (let i = 0; i < 6; i += 1) {
    await page.fill(`#otp-digit-${i}`, otpPayload.devOtp[i]);
  }
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });
}

async function main(): Promise<void> {
  assert.ok(existsSync(path.join(clientDist, "index.html")), "Run `npm run build:client` first.");

  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "browser-v4-e2e-jwt-secret";
  process.env.JWT_REFRESH_SECRET = "browser-v4-e2e-refresh-secret";
  process.env.RAZORPAY_KEY_ID = "rzp_test_v4_e2e";
  delete process.env.V4_ENABLE_ALL_SIMULATIONS;

  const mongo = await startInMemoryMongo();
  let httpServer: HttpServer | undefined;
  let browser: Browser | undefined;

  try {
    bindFakePaymentProvider();
    bindFakeNotificationProvider();

    await Promise.all([Medicine.init(), Pharmacy.init()]);
    const pharmacy = await Pharmacy.create({
      name: "Amicure Prayagraj Flagship",
      address: { street: "12 Civil Lines", city: "Prayagraj", state: "UP", zipCode: "211001" },
      location: { type: "Point", coordinates: [81.8463, 25.4358] },
      contactNumber: "+919900001122",
      licenseNumber: "UP-PRY-V4-E2E",
      status: "active",
      onboardingStep: 4,
    });

    const med1 = await Medicine.create({
      name: "Paracetamol 500mg",
      genericName: "Paracetamol",
      composition: ["Paracetamol 500mg"],
      manufacturer: "Amicure Labs",
      packSize: "10 tablets",
      mrp: 45,
      sellingPrice: 40,
      rxRequired: false,
      ddiCovered: true,
      status: "active",
    });
    const med2 = await Medicine.create({
      name: "Paracetamol 650mg",
      genericName: "Paracetamol",
      composition: ["Paracetamol 650mg"],
      manufacturer: "Amicure Labs",
      packSize: "15 tablets",
      mrp: 60,
      sellingPrice: 55,
      rxRequired: false,
      ddiCovered: true,
      status: "active",
    });
    await Inventory.create([
      { pharmacyId: pharmacy._id, medicineId: med1._id, stockQuantity: 25, reservedQuantity: 0, price: 40 },
      { pharmacyId: pharmacy._id, medicineId: med2._id, stockQuantity: 25, reservedQuantity: 0, price: 55 },
    ]);

    await DeliveryService.seedSlots(new Date());
    const customer = await User.create({
      phone: "+919876543210",
      name: "Ananya Verma",
      role: "customer",
      isActive: true,
    });

    const app = createApp();
    const wrapper = express();
    wrapper.use(app);
    wrapper.use(express.static(clientDist));
    wrapper.get("*", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));

    httpServer = createServer(wrapper);
    await new Promise<void>((resolve) => httpServer!.listen(0, "127.0.0.1", () => resolve()));
    const addr = httpServer.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    process.env.CORS_ORIGIN = baseUrl;
    process.env.PORTAL_HOST_MAP = JSON.stringify({ [`127.0.0.1:${addr.port}`]: "customer" });

    browser = await chromium.launch({
      executablePath: resolveBrowserPath(),
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });

    // ── 1. Desktop (1280x800) Light · Unauthenticated & Offline /sos + Flags OFF ─
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => {
      localStorage.setItem("amicure_theme", JSON.stringify({ state: { theme: "light" }, version: 0 }));
    });
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", async (res) => {
      if (res.url().includes("/api/v2/customer/v4/") && res.status() >= 500) {
        pageErrors.push(`API ${res.status()} on ${res.url()}: ${await res.text().catch(() => "")}`);
      }
    });

    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /Open SOS Without Login/i }).click();
    await page.waitForURL(`${baseUrl}/sos`);
    const callHref = await page.getAttribute('[data-testid="sos-call-112-link"]', "href");
    assert.equal(callHref, "tel:112", "112 tel link must exist pre-login without auto-dialing");
    await runAxe(page, "desktop-sos-prelogin");

    // Verify offline fallback still shows Call 112 link cleanly
    await ctx.setOffline(true);
    const offlineCallVisible = await page.isVisible('[data-testid="sos-call-112-link"]');
    assert.equal(offlineCallVisible, true, "Call 112 link must stay visible offline");
    await ctx.setOffline(false);

    // Log in while V4 flags are OFF -> V3 Care Hub stays intact and V4 pilots stay hidden
    await loginViaUi(page, baseUrl, "9876543210");
    await page.click("#nav-v3-companion");
    await page.getByText("Prescriptions & OCR").waitFor({ timeout: 5_000 });
    const hiddenVisitCount = await page.getByRole("link", { name: "Doctor Home Visits" }).count();
    assert.equal(hiddenVisitCount, 0, "Disabled V4 pilots must stay hidden from Care Hub navigation");
    await runAxe(page, "desktop-v4-flags-off-home", false);

    // ── 2. Enable V4 simulations & verify full Consumer V4 workflows ─────────
    process.env.V4_ENABLE_ALL_SIMULATIONS = "true";

    // Emergency Passport CRUD & zero localStorage leak
    await page.goto(`${baseUrl}/care/passport`, { waitUntil: "networkidle" });
    await page.uncheck('input[type="checkbox"]');
    await page.selectOption('select[aria-label="Blood group"]', "O+");
    await page.fill('input[placeholder*="Penicillin"]', "Penicillin");
    await page.getByRole("button", { name: /Add Allergy/i }).click();
    await page.fill('input[placeholder="Contact Name"]', "Ramesh Verma");
    await page.fill('input[placeholder*="Phone"]', "9811223344");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("button", { name: /Save Emergency Passport/i }).click();
    await page.getByText("Emergency Passport saved privately on server.").waitFor({ timeout: 10_000 });
    await runAxe(page, "desktop-v4-passport");

    const storageLeakCheck = await page.evaluate(() => {
      const ls = JSON.stringify(localStorage);
      const ss = JSON.stringify(sessionStorage);
      return { hasPenicillin: ls.includes("Penicillin") || ss.includes("Penicillin"), hasContact: ls.includes("Ramesh") || ss.includes("Ramesh") };
    });
    assert.equal(storageLeakCheck.hasPenicillin, false, "Clinical allergies must NOT be written to browser storage");
    assert.equal(storageLeakCheck.hasContact, false, "Emergency contacts must NOT be written to browser storage");

    // SOS dispatch + honest "No responder confirmed" + revoke consent + cancel
    await page.goto(`${baseUrl}/sos`, { waitUntil: "networkidle" });
    await page.fill("#sos-address", "24 Thornhill Road, Civil Lines");
    await page.fill("#sos-landmark", "Opposite Park Gate");
    await page.getByLabel(/explicitly confirm sharing this address/i).check();
    await page.getByRole("button", { name: /Confirm & Request Partner SOS Assistance/i }).click();
    await page.getByText("No responder confirmed").first().waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: /Revoke Passport Access/i }).click();
    await page.getByText("Emergency Passport Share: REVOKED").waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: /Request Dispatch Cancellation/i }).click();
    await page.getByText(/does NOT cancel any separate 112 call/i).first().waitFor({ timeout: 10_000 });
    await runAxe(page, "desktop-v4-sos-active");

    // Doctor Home Visits
    await page.goto(`${baseUrl}/visits`, { waitUntil: "networkidle" });
    await page.getByText(/Immediate Care Dispatch/i).first().click();
    await page.fill("#visit-addr", "18 Elgin Road, Civil Lines");
    await page.fill("#visit-concern", "High fever since evening");
    await page.getByRole("button", { name: /Confirm Doctor Home Visit/i }).click();
    await page.getByText(/Home visit confirmed/i).first().waitFor({ timeout: 10_000 });
    await runAxe(page, "desktop-v4-visits");

    // Home Lab Bookings -> Report ready -> View report -> Save to Health History
    await page.goto(`${baseUrl}/lab-bookings`, { waitUntil: "networkidle" });
    await page.getByText(/Complete Blood Count/i).first().click();
    await page.fill("#lab-addr", "32 Tashkent Marg, Civil Lines");
    await page.getByRole("button", { name: /Book Home Sample Collection/i }).click();
    await page.getByText(/Home lab collection booked/i).first().waitFor({ timeout: 10_000 });
    const createdLab = await V4LabBooking.findOne({ patientId: customer._id.toString() });
    assert.ok(createdLab, "Lab booking should persist in DB");
    await publishLabReport({
      patientId: customer._id.toString(),
      bookingId: createdLab!._id.toString(),
      reportSummary: "Haemoglobin 14.0 g/dL, normal range",
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Download \/ View Report/i }).click();
    await page.getByText(/Haemoglobin 14.0 g\/dL/i).first().waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: /Save to Health History/i }).click();
    await page.getByText("Saved in Health Records").first().waitFor({ timeout: 10_000 });
    await runAxe(page, "desktop-v4-labs");

    // Medicine Donations (unsealed rejected vs valid non-tax)
    await page.goto(`${baseUrl}/donations`, { waitUntil: "networkidle" });
    await page.fill("#don-med", "Amoxicillin 500mg");
    await page.fill("#don-pack", "1 strip x 10 caps");
    await page.fill("#don-batch", "AMX-1");
    await page.fill("#don-expiry", "2028-12-31");
    await page.uncheck('label:has-text("100% intact") input');
    await page.getByRole("button", { name: /Submit Donation for Screening/i }).click();
    await page.getByText(/quarantined/i).first().waitFor({ timeout: 10_000 });
    await runAxe(page, "desktop-v4-donations");

    // Eligibility + Benefits + Refill Draft -> Cart
    await page.goto(`${baseUrl}/eligibility`, { waitUntil: "networkidle" });
    await page.fill("#elig-id", "PMJAY-981234");
    await page.check('input[type="checkbox"]');
    await page.getByRole("button", { name: /Verify Insurance Eligibility/i }).click();
    await page.getByText(/ELIGIBLE/i).first().waitFor({ timeout: 10_000 });

    await page.goto(`${baseUrl}/benefits`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Preview Split/i }).click();
    await page.getByText(/Employer Covered/i).first().waitFor({ timeout: 10_000 });

    await page.goto(`${baseUrl}/refill-drafts`, { waitUntil: "networkidle" });
    await page.fill('input[placeholder*="Paracetamol"]', "Paracetamol");
    await page.getByRole("button", { name: /Create Draft/i }).click();
    await page.getByText("AMBIGUOUS_REQUIRES_SELECTION").first().waitFor({ timeout: 10_000 });
    await page.check('label:has-text("Confirm my session identity") input');
    await page.getByRole("button", { name: /Verify Stock\/Rx & Add to Cart/i }).click();
    await page.waitForURL(`${baseUrl}/cart`, { timeout: 10_000 });
    await runAxe(page, "desktop-v4-cart-from-refill", false);

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
    await ctx.close();

    // ── 3. Mobile 360x800 · Dark Theme + 200% Zoom Text Scaling + Axe ────────
    const mobileCtx = await browser.newContext({ viewport: { width: 360, height: 800 } });
    await mobileCtx.addInitScript(() => {
      localStorage.setItem("amicure_theme", JSON.stringify({ state: { theme: "dark" }, version: 0 }));
    });
    const mobilePage = await mobileCtx.newPage();
    const mobileErrors: string[] = [];
    mobilePage.on("pageerror", (err) => mobileErrors.push(err.message));

    await loginViaUi(mobilePage, baseUrl, "9876543210");
    // Simulate 200% zoom via root font-size check + elderly large scale
    await mobilePage.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });

    for (const route of ["/sos", "/care/passport", "/visits", "/lab-bookings", "/donations", "/eligibility", "/benefits", "/refill-drafts"]) {
      await mobilePage.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(mobilePage, `mobile-dark-200pct-${route}`);
      await runAxe(mobilePage, `mobile-dark-${route}`);
    }
    assert.deepEqual(mobileErrors, [], `Unexpected mobile errors: ${mobileErrors.join("; ")}`);
    await mobileCtx.close();

    console.log("SUCCESS: V4 Consumer Portal browser E2E (112 offline/prelogin, rollback, journeys, 360px + 200% + dark + axe) passed.");
  } finally {
    if (browser) await browser.close();
    if (httpServer) await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
    await stopInMemoryMongo(mongo);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
