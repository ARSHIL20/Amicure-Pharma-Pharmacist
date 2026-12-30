# Amicure Pharma — Pharmacist Portal

Hyperlocal medicine ordering and delivery platform — **Pharmacist Portal** (V4).

## Requirements

- **Node.js**: `>= 22.13.0`
- **npm**: `>= 9.0.0`

## Installation

```bash
npm ci
```

## Development

```bash
npm run dev
```

- **Development port**: `5174` (`http://localhost:5174`)
- **API proxy**: `/api/v2/pharmacist` -> `PHARMACIST_API_TARGET` (default: `http://127.0.0.1:4002`)
- **Legacy commands**: `npm run dev:legacy`, `npm run build:legacy`, `npm run typecheck:legacy`

> **Note**: Always open `http://localhost:5174` (not `127.0.0.1:5174`) so the browser `Host` and `Origin` headers match the backend portal checks. For HTTPS or a custom host, the backend must explicitly trust the exact host and origin.

## Production Build & Typecheck

```bash
npm run typecheck
npm run build
```

- **Build output directory**: `apps/pharmacist/dist`

## Environment Variables

Copy `.env.example` to `.env` or set in your shell (Vite reads `process.env` in `apps/pharmacist/vite.config.ts`):

- `PHARMACIST_API_TARGET` — Backend pharmacist API target (default: `http://127.0.0.1:4002`)
- `PHARMACIST_DEV_TLS_CERT` / `PHARMACIST_DEV_TLS_KEY` — Optional HTTPS cert/key paths for local TLS

## Authentication & Backend

- All authentication, session management, clinical reviews, prescription verification, community queue, fulfilment, and handoffs are handled by the centralized Amicure backend (`/api/v2/pharmacist`).

## Troubleshooting

- **Shared package errors**: Run `npm run build:shared` from the repository root to compile `@amicure/shared` into `shared/dist`.
- **Port 5174 in use**: `strictPort: true` is enabled; free port `5174` before starting `npm run dev`.
