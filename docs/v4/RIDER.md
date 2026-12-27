# Amicure Pharma V4 — Delivery Partner Logistics Runbook & Handover

**Branch:** `Amicure-Pharma-Delivery`  
**Baseline SHA:** `ce28ad8`  
**Feature Flag:** `FLAG_V4_COMMUNITY_TASKS` (default: `false` / OFF)

---

## 1. V4 Scope & Custody Rules

- **Ordinary Medicine Deliveries:** Continue on `/api/v2/rider/deliveries` with V3 `readinessState` gate, pickup code, customer OTP, and COD ledger.
- **Delegated Community & Lab Logistics (`/api/v2/rider/v4/tasks`):**
  - `GET /v4/tasks`, `GET /v4/tasks/:id`
  - `POST /v4/tasks/:id/{accept,decline,arrive,pickup,handover,exception,return}`
  - Requires `expectedRevision` + `Idempotency-Key` header.
  - `LAB_COURIER` tasks are invisible to ordinary riders (`x-rider-lab-qualified: true` required).
  - Broken seal (`sealIntact: false`) transitions immediately to `EXCEPTION`.
  - Strict allowlist DTO (`toV4TaskDto`) excludes all clinical, diagnostic, ABHA, and patient PII fields.

---

## 2. Synthetic Two-Device Walkthrough & Recovery

1. **Device A (Approved Rider):** Calls `POST /v4/tasks/:id/accept` with `expectedRevision: 1` and `Idempotency-Key: k1` -> `ASSIGNED` (`revision: 2`).
2. **Device B (Competing Rider):** Calls `POST /v4/tasks/:id/accept` with `expectedRevision: 1` -> `409 VERSION_CONFLICT`.
3. **Network Recovery:** On lost response, UI displays `"Awaiting confirmation..."` and refetches `GET /v4/tasks` before retrying with the same `Idempotency-Key`.
4. **In-Custody Rollback:** If `sealIntact: false` or handover fails, `POST /v4/tasks/:id/exception` -> `POST /v4/tasks/:id/return` -> `RETURNED`.
5. **Flag Off:** Setting `FLAG_V4_COMMUNITY_TASKS=false` returns `[]` from `GET /v4/tasks`, restoring V3 navigation.
