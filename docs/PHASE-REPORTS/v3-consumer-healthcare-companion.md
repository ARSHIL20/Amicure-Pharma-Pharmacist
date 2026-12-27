# Amicure Pharma V3 — Consumer Healthcare Companion Implementation & Handover Report

**Date:** 2026-12-26  
**Working Branch:** `feature/v3-consumer-healthcare-companion`  
**Baseline Commit:** `ce28ad8` (`feat(rider): implement V2 Delivery Partner portal (Phases 1-8)`, on top of `3181fe4` `master`)  
**Shared V3 Contract Version:** `v3-dev-adapter-0.1` *(development contract & adapter layer — Admin V3 integration foundation is not yet present in this repository)*  
**Status:** **PARTIAL / DEVELOPMENT ADAPTER COMPLETE** — All 6 Consumer V3 modules, contracts, permission boundaries, dev adapters, UI routes, and automated tests are implemented and passing locally, while external clinical/vendor providers (`V3_OCR_ENDPOINT`, `V3_AI_ENDPOINT`, `V3_WHISPER_ENDPOINT`, `V3_INDIC_TTS_ENDPOINT`, `AGORA_APP_ID`/`AGORA_APP_CERTIFICATE`, `ABHA_CLIENT_ID`/`ABHA_CLIENT_SECRET`, S3 private storage) and Admin/Pharmacist V3 workspaces remain external blockers. Production keeps unconfigured external V3 flags disabled by design.

---

## 1. Baseline & V2-to-V3 Gap Map

| Layer / Surface | Observed Pre-V3 State (`ce28ad8` / `3181fe4`) | V3 Consumer Upgrade Delivered | Remaining Gap / Blocker |
| --- | --- | --- | --- |
| **Shared V3 Contract & Admin Migrations** | `admin` facade `CONTRACT_ONLY`; V2 frozen at `v2-phase2`; no V3 Admin contracts or migrations existed. | Added additive `shared/src/v3/*` (`v3-dev-adapter-0.1`), exported from `shared/src/index.ts`, plus `V3*` non-conflicting Mongoose models. | Pending canonical Admin V3 integration commit & cross-portal migrations. |
| **Pharmacist Console & Review Gate** | V2 `pharmacist` facade `CONTRACT_ONLY`; V1 `/console/*` only. | V3 prescriptions route both uploads & doctor e-prescriptions into `PENDING_REVIEW` (`applyV3PharmacistReview` service seam ready; customer cannot self-approve). | Live Pharmacist V3 portal UI for OCR review, clarification requests & live 1-to-1 chat desk (`pharmacist` console build pending). |
| **Prescriptions, Private Storage & OCR** | V2 `StorageProvider` unbound (`B3`); no OCR job, revision history, or candidate separation. | Immutable `V3Prescription` revisions, `V3OcrJob` (`QUEUED/PROCESSING/SUCCEEDED/FAILED`), candidate clarification, approval invalidation on revision, signed short-lived downloads, explicit selection into V2 `validateCart`. | Production S3-compatible object storage (`B3`), malware scanning, and external medical OCR service (`V3_OCR_ENDPOINT`). |
| **Grounded Medicine Assistant & Handoff** | None in V1/V2. | `V3KnowledgeDocument` starter corpus (`kb-2026.12.1`), `en/hi/bn/ta/te` locale answers with citations, prompt-injection sanitization, immediate `112` urgent symptom interrupt, consent-gated `V3HandoffTicket`. | External LLM/RAG service (`V3_AI_ENDPOINT`), clinically signed-off full drug monograph corpus, and live pharmacist agent availability. |
| **Voice Search, TTS & Elderly Mode** | None in V1/V2. | Push-to-talk bounded mic/recording UI, editable transcript, catalog disambiguation confirmation, localized TTS playback/unavailable fallback, persistent `useAccessibilityStore` (`elderlyMode`, `largeText`, `highContrast`, `preferredLanguage`). | External Whisper STT (`V3_WHISPER_ENDPOINT`) and Indic TTS (`V3_INDIC_TTS_ENDPOINT`) per locale. |
| **Video Consultations & E-Prescriptions** | None in V1/V2. | `V3DoctorVerification`, idempotent booking (`Idempotency-Key`), cancel, pre-join device check, short-lived session join (`recordingEnabled: false`), provenance-labeled e-prescription routed to pharmacist review. | Real Agora/WebRTC credentials (`AGORA_APP_ID` / `AGORA_APP_CERTIFICATE`), external doctor workspace, and Admin doctor credential verification. |
| **Personal Health Dashboard & ABHA** | V2 had orders & consents only. | Chronological timeline distinguishing `CLINICIAN_AUTHORED`, `PHARMACIST_VERIFIED`, `USER_SUPPLIED`, and `ORDER_HISTORY`, scoped `V3ConsentGrant` (`ACTIVE/REVOKED/EXPIRED`), correction requests, optional ABHA link state machine. | Live ABDM/ABHA gateway sandbox/production keys (`ABHA_CLIENT_ID` / `ABHA_CLIENT_SECRET`), formal data retention/deletion policy sign-off. |
| **Delivery Partner (`rider`) Baseline** | Pre-existing uncommitted `apps/rider` & `v3-rider-handover.md` edits preserved untouched on branch. | Preserved intact; rider roles & clinical data isolation strictly separated. | Cross-portal live readiness event emitter between Pharmacist V3 and Rider V3. |

---

## 2. Architecture & Change Summary

1. **Shared Contracts (`shared/src/v3/`):**
   - `flags.ts`, `prescriptions.ts`, `assistant.ts`, `voice.ts`, `chat.ts`, `consultations.ts`, `health.ts`, `realtime.ts`, `index.ts`, re-exported via `shared/src/index.ts`.
   - Enforces canonical state machines, 5 launch languages (`en`, `hi`, `bn`, `ta`, `te`), explicit handoff consent, urgent symptom detection (`containsUrgentSymptomHint`), prompt-injection sanitization (`sanitizeUntrustedText`), and strict banned-field checks on funnel telemetry.
2. **Backend Providers, Auth & V3 Services (`server/src/providers/v3/`, `server/src/modules/v3/customer/`):**
   - Added non-production development adapters (`server/src/providers/v3/adapters.ts`) with strict production lock-out when external keys are absent (`getV3FeatureStatuses`).
   - Added `authenticateV3Customer` (`auth.ts`) accepting both V2 customer portal JWTs and V1 `customer` JWTs while blocking non-customer roles (`403 FORBIDDEN`) and enforcing per-patient ownership on every endpoint.
   - Added Socket.IO V3 emitter (`realtime.ts`) and private `patient:<id>` room subscription in `server/src/realtime/server.ts` emitting canonical `{ eventId, schemaVersion: 3, entityId, revision, occurredAt }` envelopes for `prescription.ocr.updated`, `prescription.review.updated`, `chat.message.created`, `handoff.updated`, and `consultation.updated`.
   - Mounted `/api/v3/customer` in `server/src/app.ts` and expanded JSON body limit to `12mb` for base64 prescription uploads.
3. **Consumer Frontend (`client/src/`):**
   - Added `client/src/api/v3.ts` (`V3ApiError`, active token attachment, `Idempotency-Key` generation).
   - Added non-clinical `client/src/store/accessibility.store.ts` (`elderlyMode`, `largeText`, `highContrast`, `preferredLanguage`), `html.elderly-mode` / `html.high-contrast` rules in `client/src/index.css`, and cache-clearing on logout/account switch in `client/src/App.tsx`.
   - Added lazy-loaded Consumer V3 pages matching `docs/UI-UX-DESIGN-SPEC.md` (`V3PrescriptionsPage`, `V3AssistantPage`, `V3PharmacistChatPage`, `V3ConsultationsPage`, `V3HealthRecordsPage`, `V3AccessibilitySettingsPage`) wired into `client/src/router/index.tsx` and accessible via header `Care Hub` menu (`CustomerLayout.tsx`) and `ProfilePage.tsx`, preserving all V2 shopping flows intact.

---

## 3. Feature Status Matrix

| Feature / Capability | Status Classification | Notes |
| --- | --- | --- |
| Shared V3 Zod Contracts (`shared/src/v3/*`, `v3-dev-adapter-0.1`) | `implemented-and-tested` | 62/62 shared tests pass; pending Admin V3 upstream alignment. |
| Prescription Revisions, Clarifications, Invalidation & Cart Gate | `implemented-and-tested` | Tested end-to-end with `MongoMemoryServer` (`routes.test.ts`). |
| Private Short-Lived Signed Blob Storage (`V3PrivateBlob` dev store) | `mocked-for-development` | Used only when `NODE_ENV !== "production"`; production throws `PROVIDER_NOT_CONFIGURED` until S3 (`B3`) is bound. |
| Automated Prescription OCR (`runV3OcrAdapter`) | `mocked-for-development` | Deterministic hint/catalog extraction in dev; disabled in production without `V3_OCR_ENDPOINT`. |
| Grounded Assistant, Urgent `112` Guidance & Consent Handoff | `implemented-and-tested` *(LLM retrieval `mocked-for-development`)* | Starter reviewed `V3KnowledgeDocument` corpus & injection guard verified in tests; live RAG endpoint (`V3_AI_ENDPOINT`) pending. |
| Push-to-Talk Voice UI, Disambiguation, Indic TTS & Elderly Mode | `implemented-and-tested` *(Whisper/Indic TTS `mocked-for-development`)* | Typed & editable transcript fallback always active; external Whisper/Indic TTS endpoints disabled in prod unless configured. |
| Verified Pharmacist 1-to-1 Chat (Patient Side & Thread Isolation) | `implemented-and-tested` *(Agent Desk `blocked`)* | Patient API & UI work cleanly and report honest `UNAVAILABLE` when no pharmacist is online; Pharmacist V3 desk not built yet. |
| Doctor Video Consultations & E-Prescription Review Gate | `implemented-and-tested` *(Agora RTC token `mocked-for-development`)* | Idempotent booking & pharmacist-gated e-prescription routing tested; Agora live video SDK & doctor portal pending. |
| Personal Health Timeline, Scoped Consents & Privacy Analytics | `implemented-and-tested` | Provenance separation, consent revocation enforcement, and clinical-field rejection tested. |
| Optional ABHA Linking (`UNLINKED/PENDING/LINKED/FAILED/EXPIRED/REVOKED`) | `sandbox-only` / `mocked-for-development` | Local state adapter verifies OTP-free storage & failed-link isolation; real ABDM gateway credentials (`ABHA_CLIENT_ID`) unconfigured. |
| Admin V3 Contracts, Pharmacist V3 Console & Cross-Portal Live Dispatch Sync | `blocked` | Owned by separate Admin & Pharmacist prompts. |
| V4 Scope Exclusions (SOS dispatch, Doctor-at-Home, Donations, Labs, Insurance, AYUSH, Corporate, Blockchain, Smart-Speaker Refills) | `deferred` | Deliberately excluded per V3 scope spec. |

---

## 4. Configuration Examples (Without Secrets) & Setup

See [`.env.example`](../../.env.example) for the full template. Optional V3 environment variables (unset by default in dev, triggering explicit non-production `dev_adapter` mode):

```env
# Optional external V3 providers (keep unset locally for dev adapters; required in production to enable flags)
# V3_OCR_ENDPOINT=<CHANGE_ME>
# V3_AI_ENDPOINT=<CHANGE_ME>
# V3_WHISPER_ENDPOINT=<CHANGE_ME>
# V3_INDIC_TTS_ENDPOINT=<CHANGE_ME>
# AGORA_APP_ID=<CHANGE_ME>
# AGORA_APP_CERTIFICATE=<CHANGE_ME>
# ABHA_CLIENT_ID=<CHANGE_ME>
# ABHA_CLIENT_SECRET=<CHANGE_ME>
# ABHA_GATEWAY_URL=<CHANGE_ME>
# V3_PRIVATE_LINK_SECRET=<CHANGE_ME_min_32_chars>
```

**Local Run Instructions:**
1. Ensure `.env` exists (copied from `.env.example`) and run `npm install`.
2. Start backend + in-memory MongoDB + seeded catalog: `npx tsx scripts/dev-memory-mongo.ts` (if port `3000` is occupied externally, set `PORT` + Vite proxy target accordingly).
3. Start consumer portal: `npm run dev:client` (`http://localhost:5173`).
4. Sign in via `/login` (with `OTP_PROVIDER=mock`), then open **Care Hub** in the header or links inside `/profile` for `/prescriptions`, `/assistant`, `/pharmacist-chat`, `/consultations`, `/health-records`, and `/settings/accessibility`.

---

## 5. Verification Commands & Observed Results

All checks below ran cleanly **after** the final TypeScript/code edits on `feature/v3-consumer-healthcare-companion`:

| Check | Exact Command | Observed Result |
| --- | --- | --- |
| Monorepo ESLint | `npm run lint` | **PASS** — 0 errors across `client`, `server`, and `shared` |
| Monorepo TypeScript | `npm run typecheck` | **PASS** — `build:shared` + `typecheck:client`, `typecheck:server`, `typecheck:shared` (0 errors) |
| Rider App TypeScript | `npx tsc --project apps/rider/tsconfig.json --noEmit` | **PASS** — 0 errors |
| Brand & Secret Guard | `npm run check-brand` | **PASS** — `SUCCESS: No retired brand names found outside allowed directories.` |
| Production Build | `npm run build` | **PASS** — `shared` tsc, `client` Vite build (`1,933` modules, lazy V3 chunks emitted), `server` tsc |
| Shared Vitest Suite | `npm run test:shared` *(via `npm run test`)* | **PASS** — **7 files, 62 tests passed** (includes `shared/src/v3/contracts.test.ts` 5/5) |
| Server Vitest Suite | `npm run test:server` *(via `npm run test`)* | **PASS** — **46 files, 391 tests passed** (includes V1 pentest, V2 integration/realtime/commerce regression, and `server/src/modules/v3/customer/routes.test.ts` 4/4) |
| Client Vitest Suite | `npm run test:client` *(via `npm run test`)* | **PASS** — **8 files, 33 tests passed** (includes `client/src/api/v3.test.ts` 2/2) |
| Browser E2E & Axe | `npm run test:browser` | **PASS** — `SUCCESS: V1 Phase 10 browser E2E (desktop light + mobile dark + axe) passed.` |

---

## 6. Remaining Operational Dependencies & Approvals

- Admin integration contract & cross-portal database migrations replacing temporary `v3-dev-adapter-0.1`.
- Pharmacist V3 web portal implementation for OCR review, candidate clarification requests, and live 1-to-1 clinical chat responses.
- Provisioned production/sandbox credentials and legal/clinical approvals for: Private S3 Object Storage + malware scan (`B3`), OCR provider, Whisper STT & Indic TTS, Agora RTC server credentials + verified doctor workspace, ABDM/ABHA HiU keys, clinically licensed DDI & medicine monograph dataset (`B2`), and retention/deletion policy sign-off.
- Do not enable `FLAG_V3_OCR`, `FLAG_V3_ASSISTANT`, `FLAG_V3_VOICE`, `FLAG_V3_PHARMACIST_CHAT`, `FLAG_V3_CONSULTATIONS`, `FLAG_V3_HEALTH_RECORDS`, or `FLAG_V3_ABHA` in production until these dependencies are provisioned and independently verified.
