# Amicure Pharma — Pharmacist Portal

Hyperlocal pharmacy ordering platform for India — Pharmacist Console & Fulfillment Portal

## Overview

Amicure Pharma — Pharmacist Portal enables registered pharmacists to verify prescriptions, perform drug-interaction and clinical safety checks, manage pharmacy inventory, and process customer orders.

**Tech Stack:**
- **Frontend**: React + Vite + TypeScript, Tailwind CSS, Zustand, TanStack Query
- **Backend**: Node.js + Express + TypeScript (modular monolith), MongoDB, Redis
- **Dev**: Docker, GitHub Actions, ESLint, Prettier, Vitest, Playwright

## Prerequisites

- Node.js >=20.0.0
- npm >=9.0.0
- Docker and Docker Compose (for local development)
- Git

## Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/ARSHIL20/Amicure-Pharma-Pharmacist.git
   cd Amicure-Pharma-Pharmacist
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development services**
   ```bash
   # Start MongoDB, Redis, and MinIO
   docker-compose up -d

   # Start the application
   npm run dev
   ```

4. **Environment variables**
   Copy `.env.example` to `.env` and configure your local values (never commit `.env` or real credentials):
   ```bash
   cp .env.example .env
   ```

## Development

- `npm run dev` - Start both client and server in development mode
- `npm run dev:client` - Start only the frontend (Vite dev server)
- `npm run dev:server` - Start only the backend (TSX watch)
- `npm run lint` - Run ESLint across all workspaces
- `npm run typecheck` - Run TypeScript type checking across all workspaces
- `npm run test` - Run Vitest tests
- `npm run build` - Build all packages for production
