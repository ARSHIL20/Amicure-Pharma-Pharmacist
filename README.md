# Amicure Pharma — Pharmacist Portal

## About

**Amicure Pharma — Pharmacist Portal** is the dedicated pharmacist console and fulfillment workspace for the Amicure Pharma hyperlocal healthcare platform. It enables registered pharmacists to verify prescriptions, perform drug-interaction and clinical safety checks, manage pharmacy inventory, and process orders.

---

## Pharmacist Console Capabilities

- **Prescription Verification:** Review uploaded prescriptions, validate dosage/regimen, and approve or flag orders for clinical safety.
- **Order Fulfillment:** Manage incoming pharmacy orders, pack items, and coordinate handover with delivery partners.
- **Inventory & Catalog:** Track stock levels, batch availability, and pharmacy-specific catalog items.
- **Role-Isolated Access:** Enforced pharmacist authentication and portal-scoped API routes.

---

## Platform Websites

| Website | Workspace | Description |
| --- | --- | --- |
| **Customer Website** | `client/` | Medicine ordering, prescription upload, order tracking, and healthcare companion. |
| **Pharmacist Console** | `client/` (`/console`) | Prescription verification, order fulfillment, and inventory management. |
| **Admin Dashboard** | `client/` (`/admin`) | Pharmacy onboarding, catalog management, order oversight, and audit logs. |
| **Delivery Partner Website (PWA)** | `apps/rider/` | Rider onboarding, assigned deliveries, handover verification, and earnings. |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Websites["Portal Websites"]
    C["Customer Website (client/)"]
    PH["Pharmacist Console (/console)"]
    AD["Admin Dashboard (/admin)"]
    R["Delivery Partner PWA (apps/rider/)"]
  end

  subgraph Shared["Shared Contracts (shared/)"]
    S["Zod Schemas, DTOs & Feature Flags"]
  end

  subgraph Server["Modular Monolith API (server/)"]
    P["Host Portal Context & Auth"]
    API["/api/v1, /api/v2, /api/v3"]
  end

  subgraph Data["Data & Storage"]
    M[("MongoDB")]
    RD[("Redis")]
    ST["Private Object Storage"]
  end

  C --> P
  PH --> P
  AD --> P
  R --> P
  C -.-> S
  R -.-> S
  P --> API
  API --> M
  API --> RD
  API --> ST
```

---

## Tech Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Zustand, TanStack Query
- **Backend:** Node.js, Express, TypeScript, Mongoose (MongoDB), ioredis (Redis), Socket.IO, JWT
- **Shared Contracts:** Zod (`@amicure/shared`)
- **Testing & Quality:** Vitest, Supertest, `mongodb-memory-server`, Playwright, `axe-core`, ESLint, Prettier
- **Infrastructure:** Docker, Docker Compose, GitHub Actions

---

## Project Structure

```text
├── apps/rider/    # Delivery Partner PWA
├── client/        # Customer Website, Pharmacist Console & Admin Dashboard
├── server/        # Express modular monolith API
├── shared/        # Shared Zod schemas, DTOs, and feature flags
├── scripts/       # Dev runners, seeders, brand check & Playwright E2E
└── docs/          # Design spec, phase reports & progress tracking
```

---

## Prerequisites

- **Node.js** >= 20.0.0
- **npm** >= 9.0.0
- **Docker & Docker Compose** (optional for local MongoDB/Redis/MinIO)

---

## Local Setup & Running

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your local development values. Never commit `.env` or real credentials.

3. **Start locally (in-memory MongoDB)**
   ```bash
   # Terminal 1: Start API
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
| `npm run dev` | Start client and server in development mode |
| `npm run dev:client` | Start the Vite frontend dev server |
| `npm run dev:server` | Start the Express backend in watch mode |
| `npm run lint` | Run ESLint across all workspaces |
| `npm run typecheck` | Run TypeScript type checking across all workspaces |
| `npm run test` | Run Vitest suites (`client`, `server`, `shared`) |
| `npm run test:browser` | Run Playwright + `axe-core` E2E suite |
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
