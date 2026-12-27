# Amicure Pharma V4 — Consumer Portal Handover (`Emergency + Community`)

**Contract Version:** `v4-consumer-local-0.1`  
**Branch:** `Amicure-Pharma`  
**Baseline Merged:** `feature/v3-consumer-healthcare-companion` (`7bd465d`) + `Amicure-Pharma-Delivery` (`8045d12`) at `2056a3b`  
**Foundation Notes:** On baseline checkout, `AGENTS.md`, `docs/v4/CONTRACT.md`, `shared/src/v4`, and `server/src/modules/v4` were absent (`docs/v4/RIDER.md` & `server/src/modules/v2/rider/v4-tasks.service.ts` already existed for Rider `NGO_PICKUP` and `LAB_COURIER` workflows). Consumer V4 was implemented via an isolated typed shared contract (`shared/src/v4/*`), backend facade (`server/src/modules/v2/customer/v4/*`), and lazy-loaded UI pages (`client/src/pages/v4/*`).

---

## 1. Architecture & Route Mapping

| Surface | Backend API (`/api/v2/customer/v4`) | Frontend Route | Access & Safety Rules |
| --- | --- | --- | --- |
| Contract & Pre-Login 112 Info | `GET /contract`, `GET /emergency/public-info` | `/sos`, `/login` link | Public (`skipAuth`), always exposes visible `"112"` + `tel:112` without GPS, AI, payment, or auto-dial |
| Emergency SOS | `GET /sos`, `POST /sos`, `GET /sos/:id`, `POST /sos/:id/cancel` | `/sos` | Customer auth + `Idempotency-Key` dedupe + zone check (`211001`–`211003`) + manual address fallback + skippable triage + `"No responder confirmed"` default + `expectedRevision` `409` guard |
| Emergency Passport & Consents | `GET /passport`, `PUT /passport`, `POST /passport/consents/:consentId/revoke` | `/care/passport` | Source (`PATIENT_ENTERED` vs `VERIFIED_RECORD`), date & unknown flags; scoped incident/expiry responder grants; immediate revoke (`403` on next responder read); NEVER attached to family alerts |
| Doctor Home Visits | `GET /visits/slots`, `GET /visits`, `POST /visits`, `POST /visits/:id/cancel` | `/visits` | Immediate 60-min target strictly for Core `211001`; atomic slot claim (`Promise.all` race -> `409 SLOT_UNAVAILABLE`); cancellation refunds; visit e-prescriptions route to `V3Prescription` `PENDING_REVIEW` |
| Home Diagnostic Labs | `GET /lab-bookings/tests`, `GET /lab-bookings`, `POST /lab-bookings`, `POST /lab-bookings/:id/cancel`, `GET /lab-bookings/:id/report-link`, `GET /lab-bookings/:id/report?token=...`, `POST /lab-bookings/:id/save-to-history` | `/lab-bookings` | Creates Rider `V4LogisticsTask` (`LAB_COURIER`); short-lived HMAC signed private download with `Cache-Control: no-store, private`; cross-patient/expired rejected `403`; explicit save to `V3HealthRecord` |
| Medicine Donations (Non-Tax) | `GET /donations`, `POST /donations`, `POST /donations/:id/schedule-pickup` | `/donations` | Unsealed (`sealIntact: false`) & expired rejected/quarantined immediately; private label upload (`JPEG`/`PNG`/`PDF` magic-byte check); creates Rider `V4LogisticsTask` (`NGO_PICKUP`); idempotent callback issues single `NONTAX-*` acknowledgement (`taxEligible: false`) |
| Insurance Eligibility & Claims | `GET /eligibility`, `POST /eligibility/check`, `GET /claims`, `POST /claims`, `POST /claims/:id/resubmit` | `/eligibility`, `/claims` | Explicit consent required (ABHA ≠ insurance); masked member IDs (`****-****-1234`); distinguishes `ELIGIBLE` / `INCONCLUSIVE` / `NOT_ELIGIBLE` / `PROVIDER_UNAVAILABLE`; `NEEDS_INFO` evidence resubmission with `expectedRevision` `409` check |
| Employer Benefits | `GET /benefits`, `POST /benefits/preview` | `/benefits` | Employee privacy firewall notice; calculates cap co-pay split and auto-falls back to full `patientPayablePaise` when exhausted |
| Reviewed AYUSH & Voice Refills | `GET /ayush`, `GET /refill-drafts`, `POST /refill-drafts`, `POST /refill-drafts/:id/confirm` | `/refill-drafts` | Strict server-side filtering excludes `SUSPENDED` AYUSH SKUs; voice refills stay drafts requiring disambiguation, `reauthenticated: true`, `expectedRevision`, & full V2 `validateCart` before cart addition; no blockchain |
| Case Summary | `GET /summary` | `Care Hub` / Profile | Customer-owned active counts across V4 workflows |

---

## 2. Notes on V3 Adapter Alignment

1. **Dual-JWT Authentication Adapter:** V4 routes live under `/api/v2/customer/v4/*` (behind Express `portalContext` resolving `req.portal === "customer"` via `Host`) and accept both V2 Customer Portal JWTs (`V2_JWT_KEY_CUSTOMER`) and active V1 Customer JWTs (`JWT_SECRET`, `role: "customer"`) while rejecting `pharmacist`, `rider`, `admin`, and wrong portals with `403`.
2. **Full-Page Reload Continuity (`client/src/api/v4.ts`):** Browser refreshes wipe in-memory bearer tokens cleanly (`client.ts` & `v2.ts`); `v4Request` performs a single-flight `POST /api/v1/auth/refresh` recovery on `401` and clears stale bearer storage if refresh fails, never persisting sensitive health, passport, insurance, or location state in `localStorage`/`sessionStorage`/`sw.js`.
3. **Cross-Generation Reuse (No Duplicate Models Created):** Reused existing Mongo models `V3PrivateBlob`, `V3Prescription`, `V3HealthRecord`, `Medicine`, `Pharmacy`, and Rider `V4LogisticsTask` (`NGO_PICKUP` & `LAB_COURIER`) cleanly.

---

## 3. Feature Flags, Demo Setup & Rollback

### Feature Flags (All Default OFF)

Every pilot flag in `shared/src/v4/flags.ts` defaults to `false`:
- `FLAG_V4_SOS`, `FLAG_V4_VISITS`, `FLAG_V4_LABS`, `FLAG_V4_DONATIONS`, `FLAG_V4_INSURANCE`, `FLAG_V4_BENEFITS`, `FLAG_V4_AYUSH`, `FLAG_V4_REFILL_DRAFTS`
- **Production Safety Boundary (`NODE_ENV=production`):** Local simulation environment variables (`V4_ENABLE_ALL_SIMULATIONS`) are ignored in production; flags stay `disabled` (`403 FLAG_DISABLED`) unless `V4_PRODUCTION_PARTNERS_VERIFIED=true` AND per-flag partner opt-in are explicitly set.

### Local Reproducible Demo Setup

```bash
# Terminal 1: Start API with ephemeral MongoDB & deterministic V4 dev simulations enabled
V4_ENABLE_ALL_SIMULATIONS=true npx tsx scripts/dev-memory-mongo.ts

# Terminal 2: Start Vite frontend (proxies /api preserving Host: localhost:5173)
npm run dev:client
```
Visit `http://localhost:5173/sos` before login to verify immediate `"Call 112"` (`tel:112`), then sign in with demo customer `+919876543210` (OTP printed/autofilled in dev mode) to test `/care/passport`, `/sos`, `/visits`, `/lab-bookings`, `/donations`, `/eligibility`, `/claims`, `/benefits`, and `/refill-drafts`.

### Instant Rollback

Unset `V4_ENABLE_ALL_SIMULATIONS` (or set `FLAG_V4_*=false`):
- Authenticated V4 endpoints return `403 FLAG_DISABLED`.
- `CustomerLayout` Care Hub, `HomePage`, and `ProfilePage` read `GET /api/v2/customer/v4/contract` and automatically hide V4 pilot tiles/links, leaving V1–V3 navigation & checkout completely unchanged.
- `/sos` public `"Call 112"` guidance remains safely reachable.

---

## 4. Capability Classification & Missing Upstream Dependencies

| Capability / Flag | Current State (`v4-consumer-local-0.1`) | Missing Production / Sandbox Foundation Seam |
| --- | --- | --- |
| Pre-login `tel:112` SOS view & manual emergency info | Live UI & static/server public route (`enabled` always for safety) | Native OS phone dialer handles placement (`tel:112`) |
| `FLAG_V4_SOS` | `disabled` by default; `local_simulation` in dev/test when enabled | Verified 108 / private EMS dispatch webhook, standby doctor gateway, DLT SMS family gateway (`SMS_API_KEY`) |
| `FLAG_V4_VISITS` | `disabled` by default; `local_simulation` in dev/test | Admin doctor home-visit onboarding, GPS clinician dispatch, live fee refund webhook |
| `FLAG_V4_LABS` | `disabled` by default; `local_simulation` in dev/test | NABL home-collection phlebotomy scheduling API & encrypted external report bucket |
| `FLAG_V4_DONATIONS` | `disabled` by default; `local_simulation` in dev/test | Licensed partner pharmacy/NGO inspection desk & cold-chain custody receipts |
| `FLAG_V4_INSURANCE` | `disabled` by default; `local_simulation` in dev/test | NHA AB-PMJAY partner sandbox/live credentials, HPR/HFR facility approval |
| `FLAG_V4_BENEFITS` | `disabled` by default; `local_simulation` in dev/test | Employer TPA contract & employee eligibility privacy gateway |
| `FLAG_V4_AYUSH` | `disabled` by default; `local_simulation` in dev/test | Statutory AYUSH catalog approval workflow from Admin portal |
| `FLAG_V4_REFILL_DRAFTS` | `disabled` by default; `local_simulation` in dev/test | Alexa Smart Home / Google Assistant account-linking OAuth & NLU intent webhook |

---

## 5. Verification Results (Run After Final Edits)

- `npm run lint` (`eslint` across `client`, `server`, `shared`) — **PASS** (0 errors)
- `npm run typecheck` (`build:shared` + `tsc --noEmit` across `client`, `server`, `shared`) — **PASS** (0 errors)
- `npx tsc --project apps/rider/tsconfig.json --noEmit` — **PASS** (0 errors)
- `npm run check-brand` — **PASS** (no retired brand names or leaked keys)
- `npm run build` (`shared`, `client` Vite 1,947 modules with split V4 lazy chunks, `server` tsc) — **PASS**
- `npm run test`:
  - `test:client`: **9 files, 35 tests passed** (includes `client/src/api/v4.test.ts` 2/2 and `client/src/api/v3.test.ts` 2/2)
  - `test:server`: **47 files, 398 tests passed** (includes `server/src/modules/v2/customer/v4/routes.test.ts` 7/7 and `server/src/modules/v3/customer/routes.test.ts` 4/4)
  - `test:shared`: **8 files, 64 tests passed** (includes `shared/src/v4/contracts.test.ts` 2/2)
  - **Total Vitest:** **64 files, 497 tests passed**, 0 failed, 0 skipped
- `npm run test:browser` (`scripts/browser-e2e.ts`) — **PASS** (desktop light + mobile dark regression end-to-end)
- `npm run test:browser:v4` (`scripts/browser-v4-e2e.ts`) — **PASS**:
  - Offline & pre-login `/sos` (`tel:112` without auto-call)
  - V4 flags OFF rollback check on Care Hub
  - V4 flags ON journeys (`/care/passport` zero browser storage leak, `/sos` `"No responder confirmed"` & revoke & cancel notice, `/visits`, `/lab-bookings` + report view + save to health history, `/donations` unsealed quarantine rejection, `/eligibility`, `/benefits`, `/refill-drafts` to `/cart`)
  - Mobile `360×800` Dark Theme + `200%` text scaling + `axe-core` WCAG 2.0/2.1 AA (`critical=0, serious=0` on all V4 routes)
