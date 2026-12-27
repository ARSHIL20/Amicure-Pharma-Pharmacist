# Amicure Pharma

Hyperlocal pharmacy ordering, healthcare companion, and emergency/community care platform for India.

## Overview

Amicure Pharma is a full-stack TypeScript monorepo supporting customer medicine ordering, pharmacist prescription verification, delivery partner logistics, and optional healthcare/emergency companion workflows:

- **Core Pharmacy (V1):** Hyperlocal medicine search, nearby pharmacy discovery, atomic inventory reservation, DDI safety checks, Razorpay/COD checkout, and 2-hour express or scheduled delivery slots.
- **Portal Isolation & Rider Logistics (V2):** Host-isolated portal facades (`customer`, `pharmacist`, `rider`, `admin`), per-portal JWTs, idempotent mutations, Socket.IO real-time order updates, and a dedicated Rider PWA (`apps/rider`).
- **Healthcare Companion (V3):** Prescription upload & OCR review queue, grounded medicine assistant, pharmacist chat, doctor video consultations, personal health timeline, ABHA linking, and Elderly Mode accessibility (`en`, `hi`, `bn`, `ta`, `te`).
- **Emergency + Community (V4):** Pre-login/offline `112` Emergency SOS, revocable Emergency Passport, doctor home visits, home diagnostic lab bookings, non-tax medicine donations, insurance eligibility/claims, employer benefits, reviewed AYUSH catalog, and voice refill drafts (all external pilots default `OFF` behind feature flags).

---

## System Architecture

```mermaid
flowchart LR
  subgraph Clients
    C["Customer Web App (client/)"]
    R["Rider PWA (apps/rider/)"]
  end

  subgraph Shared["Shared Contracts (shared/)"]
    S["Zod Schemas, DTOs & Feature Flags"]
  end

  subgraph Server["Modular Monolith API (server/)"]
    P["Host Portal Context & Auth"]
    V1["/api/v1 (Core Pharmacy)"]
    V2["/api/v2 (Portal Facades + V4)"]
    V3["/api/v3 (Healthcare Companion)"]
  end

  subgraph Data["Data & Providers"]
    M[("MongoDB")]
    RD[("Redis")]
    ST["S3 / MinIO Private Storage"]
  end

  C --> P
  R --> P
  C -.-> S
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
├── client/             # Customer, Pharmacist Console & Admin Web App (Vite + React)
├── server/             # Express modular monolith (/api/v1, /api/v2, /api/v3)
├── shared/             # Shared Zod contracts, DTOs, errors, and feature flags
├── scripts/            # Dev memory-Mongo runner, seeders, brand check & Playwright E2E
└── docs/               # Design spec, phase reports, V4 handover & progress tracking
```

---

## Prerequisites

- **Node.js** >= 20.0.0
- **npm** >= 9.0.0
- **Git**
- **Docker & Docker Compose** (optional for local MongoDB/Redis/MinIO; an in-memory MongoDB runner is included for zero-setup local dev)

---

## Quick Start

1. **Clone and install dependencies**
   ```bash
   git clone https://github.com/Avinash3132/Amicure-pharma.git
   cd Amicure-pharma
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Fill in your local development values in `.env`. Never commit `.env` or real credentials.

3. **Run locally (zero-Docker option using in-memory MongoDB)**
   ```bash
   # Terminal 1: Start API (add V4_ENABLE_ALL_SIMULATIONS=true to preview V4 pilots)
   npx tsx scripts/dev-memory-mongo.ts

   # Terminal 2: Start Customer Vite frontend (http://localhost:5173)
   npm run dev:client
   ```

4. **Run with Docker Compose**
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
