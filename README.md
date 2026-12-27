# Amicure Pharma

Hyperlocal pharmacy ordering, clinical verification, delivery logistics, and healthcare companion platform for India.

---

## Platform Websites & Portals

Amicure Pharma is built as a unified multi-portal ecosystem sharing a single design system (`docs/UI-UX-DESIGN-SPEC.md`), shared validation contracts (`@amicure/shared`), and host-isolated backend APIs:

| Website / Portal | Workspace | Key Capabilities |
| --- | --- | --- |
| **Customer Website** | `client/` (`/`, `/sos`, `/care/*`) | Medicine search, nearby pharmacy availability, DDI safety checks, Rx upload, Razorpay/COD checkout, 2-hour express & scheduled delivery tracking, V3 Healthcare Companion (OCR, AI assistant, pharmacist chat, doctor video, health timeline, ABHA, Elderly Mode), and V4 Emergency + Community Care (`112` SOS, Emergency Passport, home visits, home labs, non-tax medicine donations, insurance/benefits, AYUSH, voice refill drafts). |
| **Pharmacist Console** | `client/` (`/console/*`) | Registered pharmacist prescription review & approval queue, order acceptance/packing/dispatch workflow, and live pharmacy inventory management. |
| **Admin Dashboard** | `client/` (`/admin/*`) | Pharmacy onboarding & verification, medicine catalog & CSV bulk import, platform-wide order monitoring, and append-only audit logs. |
| **Delivery Partner Website (PWA)** | `apps/rider/` (`:5175`) | Dedicated mobile-first Rider PWA for delivery onboarding, shift availability, assigned orders, pickup/handover proof verification, earnings ledger, and V4 `LAB_COURIER` / `NGO_PICKUP` logistics tasks. |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Websites["Portal Websites"]
    C["Customer Website (client/)"]
    PH["Pharmacist Console (client/ /console)"]
    AD["Admin Dashboard (client/ /admin)"]
    R["Delivery Partner PWA (apps/rider/)"]
  end

  subgraph Shared["Shared Contracts (shared/)"]
    S["Zod Schemas, DTOs, Error Envelope & Feature Flags"]
  end

  subgraph Server["Modular Monolith API (server/)"]
    P["Host Portal Context & Per-Portal Auth"]
    V1["/api/v1 — Core Pharmacy & Auth"]
    V2["/api/v2 — Customer, Rider & V4 Facades"]
    V3["/api/v3 — Healthcare Companion"]
  end

  subgraph Data["Data & Providers"]
    M[("MongoDB")]
    RD[("Redis")]
    ST["Private Object Storage"]
  end

  C --> P
  PH --> P
  AD --> P
  R --> P
  C -.-> S
  PH -.-> S
  AD -.-> S
  R -.-> S
  P --> V1
  P --> V2
  P --> V3
  V1 --> M
  V2 --> M
  V3 --> M
  V1 --> RD
  V2 --> RD
  V1 --> ST
  V3 --> ST
```

### Architecture Highlights

- **Host-Based Portal Isolation:** A single Express backend (`server/`) resolves `req.portal` from the `Host` header (`PORTAL_HOST_MAP` in production) and enforces strict role and portal boundaries per route prefix.
- **Atomic Inventory & Concurrency Safety:** Conditional stock reservation (`onHandQty >= reservedQty`), idempotency keys (`Idempotency-Key`), and optimistic concurrency (`expectedRevision` returning `409`) prevent overselling, duplicate dispatches, and double bookings.
- **Feature-Flagged Rollouts:** External V3/V4 integrations default to `OFF` (`false`). Local deterministic simulations are strictly gated to non-production environments.
- **Privacy & Accessibility:** Sensitive records (prescriptions, Emergency Passports, lab reports) are never cached in `localStorage`, `sessionStorage`, or Service Worker caches. All portals follow WCAG 2.0/2.1 AA contrast, Light/Dark themes, and Elderly Mode scaling.

---

## Tech Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Zustand, TanStack Query, Framer Motion, Lucide Icons
- **Backend:** Node.js, Express, TypeScript, Mongoose (MongoDB), ioredis (Redis), Socket.IO, JWT
- **Shared Contracts:** Zod (`@amicure/shared`)
- **Testing & Quality:** Vitest, Supertest, `mongodb-memory-server`, Playwright + `axe-core` (WCAG 2.0/2.1 AA), ESLint, Prettier
- **Infrastructure:** Docker, Docker Compose, GitHub Actions

---

## Project Structure

```text
├── apps/
│   └── rider/          # Delivery Partner PWA (Vite + React)
├── client/             # Customer Website, Pharmacist Console & Admin Dashboard
├── server/             # Express modular monolith (/api/v1, /api/v2, /api/v3)
├── shared/             # Shared Zod contracts, DTOs, errors, and feature flags
├── scripts/            # Dev memory-Mongo runner, seeders, brand check & Playwright E2E
└── docs/               # UI/UX design spec, phase reports, V4 handover & progress tracking
```

---

## Prerequisites

- **Node.js** >= 20.0.0
- **npm** >= 9.0.0
- **Docker & Docker Compose** (optional for local MongoDB/Redis/MinIO; an in-memory MongoDB runner is included for local development)

---

## Local Setup & Running

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your local development values. Never commit `.env` or real credentials.

3. **Start locally with in-memory MongoDB (no Docker required)**
   ```bash
   # Terminal 1: Start API (set V4_ENABLE_ALL_SIMULATIONS=true to preview V4 pilots)
   npx tsx scripts/dev-memory-mongo.ts

   # Terminal 2: Start Customer / Console / Admin frontend (http://localhost:5173)
   npm run dev:client

   # Terminal 3 (optional): Start Delivery Partner PWA (http://localhost:5175)
   npm --prefix apps/rider run dev
   ```

4. **Start with Docker Compose**
   ```bash
   docker-compose up -d
   npm run dev
   ```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start both client and server in development mode |
| `npm run dev:client` | Start the Vite frontend dev server (`:5173`) |
| `npm run dev:server` | Start the Express backend in watch mode |
| `npm run lint` | Run ESLint across `client`, `server`, and `shared` |
| `npm run typecheck` | Run TypeScript type checking across all workspaces |
| `npm run test` | Run Vitest suites (`client`, `server`, `shared`) |
| `npm run test:browser` | Run V1–V3 Playwright + `axe-core` E2E suite |
| `npm run test:browser:v4` | Run V4 Consumer Playwright + `axe-core` E2E suite |
| `npm run build` | Build `shared`, `client`, and `server` for production |
| `npm run check-brand` | Verify no retired brand names or leaked keys exist |

---

## Documentation

- [UI/UX Design Specification](docs/UI-UX-DESIGN-SPEC.md)
- [Project Progress & Phase Tracking](docs/PROGRESS.md)
- [V4 Consumer Portal Handover](docs/v4/CONSUMER.md)
- [V4 Rider Logistics Handover](docs/v4/RIDER.md)

---

## License

This project is licensed under the **MIT License**.
