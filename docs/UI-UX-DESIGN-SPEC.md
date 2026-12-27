# Amicure Pharma — Centralized UI/UX Design System & Specification

**Document status:** Single source of truth for all frontend design and UI architecture  
**Version:** 2.0  
**Date:** 2026-12-02  
**Primary Visual Reference:** Existing Customer Website ([`client/src/`](../client/src/))  
**Applies to:** Every user-facing workspace of Amicure Pharma — **Customer Website**, **Pharmacist Website** (Pharmacist Clinical Review & Pharmacy Staff Console), **Delivery Partner Website** (Rider), and **Admin Dashboard**.

> **Binding Rule.** All Amicure Pharma portals are workspaces of **one product**, not separate brands or websites. Every portal **must** reuse the identical tokens, typography, spacing, border radii, elevations, animations, accessibility guarantees, and component library extracted from the existing Customer website. Only the **information architecture, navigation items, and role-permitted actions/data** change per role.
>
> **Provenance Markers Used Throughout This Document:**
> - **`[EXTRACTED]`** — Verified directly in the existing Customer / shared client codebase (`client/index.html`, `client/src/index.css`, `client/tailwind.config.cjs`, `client/src/store/theme.store.ts`, `client/src/layouts/*`, `client/src/components/*`, `client/src/pages/*`).
> - **`[PROPOSED]`** — Standardized tokens, component variants, or role workflows not yet implemented in `client/src/` that future portals and cleanup PRs must adopt so every workspace stays unified.

---

## Table of Contents

1. [Purpose, Scope & Product Ecosystem](#1-purpose-scope--product-ecosystem)
2. [Source-of-Truth Hierarchy](#2-source-of-truth-hierarchy)
3. [Brand Identity & Naming Rules](#3-brand-identity--naming-rules)
4. [Light Mode & Dark Mode Design System](#4-light-mode--dark-mode-design-system)
   - [4.1 Light Mode Specification](#41-light-mode-specification)
   - [4.2 Dark Mode Specification](#42-dark-mode-specification)
   - [4.3 Cross-Theme Contrast & Visual Restraint Rules](#43-cross-theme-contrast--visual-restraint-rules)
5. [Centralized Design Tokens](#5-centralized-design-tokens)
   - [5.1 Semantic Color Tokens (Light & Dark)](#51-semantic-color-tokens-light--dark)
   - [5.2 Typography, Sizes, Weights & Line Heights](#52-typography-sizes-weights--line-heights)
   - [5.3 Spacing Scale & Layout Rhythm](#53-spacing-scale--layout-rhythm)
   - [5.4 Border Radius & Shape](#54-border-radius--shape)
   - [5.5 Shadows & Elevation](#55-shadows--elevation)
   - [5.6 Animation Durations & Motion](#56-animation-durations--motion)
   - [5.7 Responsive Breakpoints & Container Dimensions](#57-responsive-breakpoints--container-dimensions)
   - [5.8 Component Dimensions](#58-component-dimensions)
   - [5.9 Z-Index Hierarchy](#59-z-index-hierarchy)
   - [5.10 Iconography](#510-iconography)
6. [Layout Architecture & Responsive Standards](#6-layout-architecture--responsive-standards)
   - [6.1 Shared Navigation Shells](#61-shared-navigation-shells)
   - [6.2 Multi-Device Responsive Behavior](#62-multi-device-responsive-behavior)
7. [Reusable Component Library & Interaction State Matrix](#7-reusable-component-library--interaction-state-matrix)
   - [7.1 Universal Interaction State Rules](#71-universal-interaction-state-rules)
   - [7.2 Core UI Component Specifications (Light, Dark & All States)](#72-core-ui-component-specifications-light-dark--all-states)
   - [7.3 Clinical & Commerce Domain Components](#73-clinical--commerce-domain-components)
8. [Theme Switching Behavior](#8-theme-switching-behavior)
9. [Role-Specific UI/UX & Information Architecture](#9-role-specific-uiux--information-architecture)
   - [9.1 Customer Website (Primary Design Reference)](#91-customer-website-primary-design-reference)
   - [9.2 Pharmacist Website (Review + Pharmacy Console)](#92-pharmacist-website-pharmacist-review--pharmacy-console)
   - [9.3 Delivery Partner Website (Rider Workspace)](#93-delivery-partner-website-rider-workspace)
   - [9.4 Admin Dashboard](#94-admin-dashboard)
10. [Data Formatting, Accessibility (WCAG 2.2 AA) & Copy Guidelines](#10-data-formatting-accessibility-wcag-22-aa--copy-guidelines)
11. [Governance, Parity Matrix & Audited Inconsistencies](#11-governance-parity-matrix--audited-inconsistencies)
    - [11.1 Role Parity Matrix](#111-role-parity-matrix)
    - [11.2 Forbidden Variations & Change Control](#112-forbidden-variations--change-control)
    - [11.3 Audited Remaining Inconsistencies in Current Codebase](#113-audited-remaining-inconsistencies-in-current-codebase)
12. [Appendix A — Canonical CSS Variables (`:root` & `.dark`)](#appendix-a--canonical-css-variables-root--dark)
13. [Appendix B — Token & Pattern Implementation Map](#appendix-b--token--implementation-map)

---

## 1. Purpose, Scope & Product Ecosystem

Amicure Pharma is a hyperlocal pharmacy ordering, pharmacist verification, and rapid delivery ecosystem operating with strict regulatory compliance (Drugs & Cosmetics Act, 1940 and India DPDP Act). This specification governs the visual design and interaction architecture across every workspace:

| # | Platform / Portal | Canonical Role(s) | Primary Device Target | Shell Pattern | Current Status |
| --- | --- | --- | --- | --- | --- |
| 1 | **Customer Website** | `customer` | Mobile-first (360 px baseline) through desktop (1280 px) | Top sticky header + bottom tab bar | `[EXTRACTED]` Live (`/` routes) |
| 2 | **Pharmacist Website** | `pharmacist`, `pharmacy_staff` (`store_staff` in V2) | Tablet (`md` 768 px) & desktop (`lg` 1024 px+) | Fixed left sidebar (`w-64`) + mobile top bar/drawer | `[EXTRACTED]` V1 `/console/*` + `[PROPOSED]` V2 Pharmacist workspace extensions |
| 3 | **Delivery Partner Website** | `rider` | Mobile-first (360 px baseline; one-handed touch use) | Mobile top bar + bottom tab bar (sidebar on `lg`+ optional) | `[PROPOSED]` Backend contracts in V2; client portal pending |
| 4 | **Admin Dashboard** | `admin`, `super_admin` | Desktop (`lg` 1024 px+ / private ingress) | Shared `ConsoleLayout` sidebar + mobile drawer | `[EXTRACTED]` V1 `/admin/*` + `[PROPOSED]` analytics extensions |

**In scope:** Light & Dark Mode color systems, centralized semantic CSS/Tailwind tokens, typography, spacing, radii, shadows, motion, z-index, iconography, responsive breakpoints, reusable UI component specifications, interaction states, theme switching, role-specific IA separation, accessibility (WCAG 2.2 AA), and governance.  
**Out of scope:** Backend API schemas (`docs/API.md`, `docs/v2/SHARED-BACKEND-CONTRACT.md`), clinical/security business logic (`docs/DECISIONS.md`, `docs/ASVS-L2-ASSESSMENT.md`), and PRD operational rules (`docs/PRD-SIGNOFF.md`).

---

## 2. Source-of-Truth Hierarchy

When any two design artifacts conflict, higher precedence wins:

1. **This document (`docs/UI-UX-DESIGN-SPEC.md`)** — Canonical visual & interaction contract across all portals.
2. [`client/src/index.css`](../client/src/index.css) — Canonical CSS custom properties (`:root`, `.dark`), base rules, and `@layer components` / `@layer utilities`.
3. [`client/tailwind.config.cjs`](../client/tailwind.config.cjs) — Canonical Tailwind theme extensions (`colors`, `fontFamily`, `borderRadius`, `keyframes`, `animation`).
4. [`client/src/layouts/`](../client/src/layouts/) & [`client/src/components/`](../client/src/components/) — Canonical React shells and shared UI primitives.
5. [`docs/DECISIONS.md`](../docs/DECISIONS.md) — Architectural rationale for palette, typography, radii, and map-free customer order tracking (`D7`).

Any new token or reusable pattern introduced during Pharmacist, Delivery Partner, or Admin development **must** be added here and in the shared CSS/Tailwind configuration in the same change set.

---

## 3. Brand Identity & Naming Rules

### 3.1 Brand Elements `[EXTRACTED]`

| Element | Specification | Source |
| --- | --- | --- |
| **Brand Display Name** | **Amicure Pharma** | `client/index.html`, `manifest.webmanifest` |
| **Stacked Wordmark** | Line 1: **`Amicure`** (`font-heading font-bold text-foreground`)<br>Line 2: **`PHARMA`** (`text-xs font-medium text-muted-foreground tracking-widest uppercase`) | `BrandLogo.tsx` |
| **Tagline / Positioning** | "Your trusted pharmacy, at your door" / "Pharmacist-verified · 2-hour express" | `UI-UX-DESIGN-SPEC`, `HomePage.tsx` |
| **Logo Asset** | Transparent PNG mark at `client/public/brand/logo.png` | `client/public/brand/logo.png` |
| **PWA Metadata** | `short_name: "Amicure"`, `theme_color: "#1B5E3B"`, `background_color: "#ffffff"` (`#F7F5E8` recommended for Light splash parity) | `client/public/manifest.webmanifest` |

### 3.2 Logo Usage Rules `[EXTRACTED]`

- Render exclusively via [`BrandLogo`](../client/src/components/BrandLogo.tsx). Direct `<img src="/brand/logo.png">` tags outside `BrandLogo.tsx` are forbidden.
- **Sizes:** `sm` (`28 px` icon, `text-base`), `md` (`36 px` icon, `text-xl`, default), `lg` (`48 px` icon, `text-2xl`), `xl` (`64 px` icon, `text-3xl`).
- **Variants:** `full` (icon + stacked wordmark) and `mark` (icon only — used when space is constrained such as hero spotlight).
- **Theme Adaptation:**
  - **Light Mode:** `.brand-logo-img` applies `filter: contrast(1.1) brightness(1)` keeping the deep forest-green mark crisp.
  - **Dark Mode:** `.dark .brand-logo-img` applies `filter: brightness(0) invert(1)` rendering a clean white mark; `.dark .brand-mark-img` adds `drop-shadow(0 3px 12px hsl(133 45% 65% / 0.4))`.
  - **Halo:** Optional `glow` prop enables `.hero-logo-halo` behind the mark (`hsl(123 45% 58% / 0.4)` light, `hsl(133 45% 65% / 0.45)` dark).
- **Clear Space:** Minimum `0.5 ×` mark width on all four sides. Never stretch, rotate, recolor manually, or frame inside a rigid solid box on hero panels.

### 3.3 Brand Voice & Naming Guard `[EXTRACTED]`

- **Personality:** Clinical-warm, calm, reassuring, trustworthy, crisp. No neon, no pure-black austerity, no visual clutter.
- **Retired Names Guard:** Retired project names checked by [`scripts/check-brand.mjs`](../scripts/check-brand.mjs) (`npm run check-brand`) must never appear in shipped code, assets, or configuration. All roles share the exact **Amicure Pharma** identity with **zero** role-specific color themes.

---

## 4. Light Mode & Dark Mode Design System

Amicure Pharma maintains a **botanical clinical duality**: **Warm Cream & Forest Green** in Light Mode and **Deep Forest & Sage** in Dark Mode. Dark Mode is the same layout, spacing, typography, hierarchy, and geometry with theme-mapped token values — never a separate design.

### 4.1 Light Mode Specification

#### 1. Primary & Secondary Brand Colors `[EXTRACTED]`
- **Primary (`--primary`):** `#1B5E3B` (`152 54% 23%`) — Deep forest green. Used for primary CTAs, active navigation pills/indicators, text links, focus rings, and hero highlights. Text on Primary (`--primary-foreground`): `#FFFFFF`.
- **Secondary (`--secondary`):** `#4E9A51` (`123 33% 46%`) — Botanical leaf green. Used for secondary tint washes (`bg-secondary/10`), icons, progress fills, and trust badges. Text on Secondary (`--secondary-foreground`): `#FFFFFF`. *(Contrast rule: never use `#4E9A51` for small body text.)*
- **Accent (`--accent`):** `#A8C6A2` (`123 24% 71%`) — Soft sage green for subtle fills, selected table rows (`bg-accent/40`), decorative pill backgrounds, and soft borders.

#### 2. Main Background Colors `[EXTRACTED]`
- **App Canvas (`--background`):** `#F7F5E8` (`55 27% 95%`) — Warm parchment cream canvas across Customer, Console, and Admin layouts, eliminating sterile clinical glare.
- **Sticky Header Backdrop:** `hsl(55 27% 95% / 0.90)` (`bg-background/90 backdrop-blur-xl`).

#### 3. Card & Container Background Colors `[EXTRACTED]` / `[PROPOSED]`
- **Primary Surface / Cards / Sidebar / Modals (`--surface`, `--card`):** `#FFFFFF` (`0 0% 100%`) — Pure white surfaces crisp against the `#F7F5E8` warm cream canvas.
- **Glass Floating Cards (`.glass-card`):** `hsl(0 0% 100% / 0.80)` with `backdrop-blur-xl` and hairline border.
- **Muted / Nested Containers (`--muted`):** `#EDEADF` (`55 20% 90%`) — Warm stone-cream wash for nested info panels, skeleton bases, inactive switch tracks, and table hover washes (`bg-muted/50` / `bg-muted/40`).
- **Raised Surface (`--surface-raised`) `[PROPOSED]`:** `#FAF9F2` (`55 33% 97%`) — Subtle lifted container surface for tab rails (`SlotPicker`) and nested input strips (`CheckoutPage`).

#### 4. Text Colors `[EXTRACTED]`
- **Primary Body & Headings (`--foreground`, `--card-foreground`):** `#22332B` (`152 20% 17%`) — Deep charcoal-pine for high readability (`~11.6:1` on white, `~10.7:1` on cream).
- **Secondary / Muted Text (`--muted-foreground`):** `#53665B` (`152 11% 37%`) — Pine-slate gray for captions, labels, timestamps, placeholders, and inactive navigation (`~5.4:1` on white).
- **Text on Primary / Danger / Warning Fills:** `#FFFFFF` (`0 0% 100%`).

#### 5. Navigation Bar & Sidebar Colors `[EXTRACTED]`
- **Customer Top Header:** `bg-background/90` (`#F7F5E8` @ 90%) + `backdrop-blur-xl`, bottom hairline `border-border/70` (`#D9D6BF` @ 70%).
- **Customer / Rider Bottom Bar:** `bg-surface/95` (`#FFFFFF` @ 95%) + `backdrop-blur-xl`, top border `border-border/70`, shadow `0 -8px 24px rgba(20, 40, 28, 0.06)`. Active icon/label: `#1B5E3B` inside `hsl(152 54% 23% / 0.12)` pill; inactive: `#53665B`.
- **Console / Admin Sidebar (`w-64`):** `bg-surface` (`#FFFFFF`), right border `border-border` (`#D9D6BF`). Active item: `bg-primary/10 text-primary`; idle: `text-muted-foreground` hovering to `bg-muted text-foreground`. Mobile top header: `bg-surface/80 backdrop-blur-xl`.

#### 6. Button Colors & Interaction States `[EXTRACTED]` / `[PROPOSED]`
- **Primary (`.btn-primary`):** Fill `#1B5E3B`, text `#FFFFFF`. Hover `opacity-90`; Active `scale-[0.98]`; Disabled `opacity-50`.
- **Secondary (`.btn-secondary`):** Fill `hsl(123 33% 46% / 0.10)`, text `#1B5E3B`, border `hsl(123 33% 46% / 0.30)`. Hover `hsl(123 33% 46% / 0.20)`.
- **Outline (`btn-outline`) `[PROPOSED]`:** Fill `#FFFFFF`, border `1px solid #D9D6BF`, text `#22332B`. Hover `bg-muted` (`#EDEADF`).
- **Ghost (`.btn-ghost`):** Transparent fill, text `#53665B`. Hover `bg-muted` + text `#22332B`.
- **Destructive:** Text `#B3261E` on transparent/soft-tinted fill (`hover:bg-danger/10`) or solid `#B3261E` + `#FFFFFF` text for irreversible modal confirms.

#### 7. Input Fields & Form Styling `[EXTRACTED]`
- **Base Input (`.input-base`):** Surface `#FFFFFF`, border `1px solid #D9D6BF` (`--input`), text `#22332B`, placeholder `#53665B`.
- **Focus State:** Border `#1B5E3B` + focus halo `ring-2` of `hsl(152 54% 23% / 0.20)`.
- **OTP Digit Boxes (`.otp-digit`):** `border-2 border-input` on `#FFFFFF`; filled state shifts to `border-primary/60 bg-primary/5`; error state shifts to `border-danger bg-danger/5`.

#### 8. Border & Divider Colors `[EXTRACTED]`
- **Default Structural Border (`--border`):** `#D9D6BF` (`46 20% 81%`) — Warm stone border separating cards, tables, modals, and sidebar edges cleanly without harsh cold gray lines.
- **Hairline / Subtle Border:** `hsl(46 20% 81% / 0.70)` (headers/bottom bar) or `0.50` (`.glass-card`).

#### 9. Hover & Focus Effects `[EXTRACTED]`
- **Interactive Card Hover (`MedicineCard`):** Border shifts to `hsl(152 54% 23% / 0.40)`, background washes to `hsl(152 54% 23% / 0.05)`, elevation rises to `shadow-sm`.
- **Row Hover:** `bg-muted/50` (`hsl(55 20% 90% / 0.50)`).
- **Keyboard Focus (`:focus-visible`):** `2 px` solid `#1B5E3B` (`--ring`) with `2 px` `#F7F5E8` (`--background`) offset.

#### 10. Shadows & Elevation `[EXTRACTED]` / `[PROPOSED]`
Light Mode combines a `1 px` `#D9D6BF` border with soft warm/pine-tinted shadows:
- Card default (`.card`): `0 1px 2px 0 rgb(0 0 0 / 0.05)` (`shadow-sm`).
- Floating Bottom Bar: `0 -8px 24px rgba(20, 40, 28, 0.06)`.
- Auth / Modal Panel (`.login-panel`): `0 28px 70px -32px hsl(152 20% 17% / 0.24)`.
- Hero Showcase (`.hero-panel`): `0 28px 72px -28px hsl(152 54% 23% / 0.34)` + top inner specular highlight `inset 0 1px 0 hsl(0 0% 100% / 0.82)`.

#### 11. Semantic Status Colors `[EXTRACTED]` / `[PROPOSED]`
- **Success (`--success` `[PROPOSED]` / `--primary` `[EXTRACTED]`):** `#166534` / `#1B5E3B`; badge wash `bg-primary/10` (`#1B5E3B` @ 10%), border `bg-primary/20`, text `#1B5E3B`.
- **Warning / Rx Gate (`--warning` `[EXTRACTED]`):** `#8A5A00` (`35 100% 27%`); badge wash `hsl(35 100% 27% / 0.15)`, border `hsl(35 100% 27% / 0.30)`, text `#8A5A00`.
- **Error / Destructive (`--danger` `[EXTRACTED]` / `--destructive` `[PROPOSED]`):** `#B3261E` (`4 69% 40%`); badge wash `hsl(4 69% 40% / 0.10)`, border `hsl(4 69% 40% / 0.20)`, text `#B3261E`.
- **Information (`--info` `[PROPOSED]`):** `#1D5F7A` (`197 62% 30%`) — Clinical teal-slate harmonizing with forest green; surface wash `hsl(197 62% 30% / 0.10)`, border `0.25`.

#### 12. Tables, Charts & Dashboard Widgets `[EXTRACTED]` / `[PROPOSED]`
- **Tables (`AdminOrdersPage`, `AdminAuditLogsPage` `[EXTRACTED]`):** Surface `#FFFFFF`, rounded `16 px` (`rounded-2xl` / `rounded-card`), outer border `#D9D6BF`; header bar `hsl(55 20% 90% / 0.40)` with `#53665B` uppercase/semibold header cells; row dividers `#D9D6BF`; exception row wash `hsl(4 69% 40% / 0.05)`.
- **Dashboard KPI Stat Tiles (`AdminDashboardPage` `[EXTRACTED]`):** `#FFFFFF` card, `#D9D6BF` border, `20 px` padding (`p-5`), uppercase `text-xs` `#53665B` label, `text-2xl font-bold font-heading` `#22332B` value, `32 px` (`w-8 h-8`) tinted icon square.
- **Charts & Analytics (`[PROPOSED]`):** Series 1 `#1B5E3B` (`--primary`), Series 2 `#4E9A51` (`--secondary`), Series 3 `#1D5F7A` (`--info`), Series 4 `#8A5A00` (`--warning`), Series 5 `#6E8F7B` (sage-slate). Gridlines `#D9D6BF` @ 50%; axis labels `#53665B`; tooltip uses `.glass-card`.

---

### 4.2 Dark Mode Specification

Dark Mode shifts every surface to a **deep forest-slate hierarchy** (`#0E2418` -> `#16341F` -> `#203B2A`) while preserving identical structure, spacing, border radius, and typographic contrast. **Pure `#000000` canvas backgrounds and neon glowing borders are strictly avoided.**

#### 1. Primary & Secondary Brand Colors `[EXTRACTED]`
- **Primary (`--primary`):** `#7FB98A` (`133 26% 62%`) — Luminous sage green tuned for crisp legibility on dark forest surfaces (`~8.3:1` against `#0E2418`, `~6.7:1` against `#16341F`). Text on Primary (`--primary-foreground`): `#0E2418` (deep pine — dark-on-light contrast instead of low-contrast white on sage).
- **Secondary (`--secondary`):** `#4E7A58` (`133 22% 40%`) — Mid moss green for subtle fills, icons, and progress fills. Text on Secondary (`--secondary-foreground`): `#EAF2EC`.
- **Accent (`--accent`):** `#4E7A58` (`133 22% 40%`) — Selected rows and soft highlights *(never body text; ~3.3:1 contrast)*.

#### 2. Main Background Colors `[EXTRACTED]`
- **App Canvas (`--background`):** `#0E2418` (`152 38% 8%`) — Deep botanical pine canvas; softer on eyes than pure black and prevents OLED halation.
- **Sticky Header Backdrop:** `hsl(152 38% 8% / 0.90)` (`bg-background/90 backdrop-blur-xl`).

#### 3. Card & Container Background Colors `[EXTRACTED]` / `[PROPOSED]`
- **Primary Surface / Cards / Sidebar / Modals (`--surface`, `--card`):** `#16341F` (`152 37% 15%`) — Distinct tonal step (+7% lightness over canvas) framed by a visible `#2B4C37` border.
- **Glass Floating Cards (`.glass-card`):** `hsl(152 37% 15% / 0.80)` with `backdrop-blur-xl` and `hsl(152 29% 24% / 0.50)` border.
- **Muted / Nested Containers (`--muted`):** `#203B2A` (`152 30% 18%`) — Used for skeleton shimmer tracks, subtle container wells, and hover washes.
- **Raised Surface (`--surface-raised`) `[PROPOSED]`:** `#1D4028` (`152 37% 18%`) — Elevated segment rail / nested field background above `--surface`.

#### 4. Text Colors `[EXTRACTED]`
- **Primary Body & Headings (`--foreground`, `--card-foreground`):** `#EAF2EC` (`128 30% 93%`) — Soft botanical off-white avoiding `#FFFFFF` glare (`~11.8:1` on `#16341F`, `~14.6:1` on `#0E2418`).
- **Secondary / Muted Text (`--muted-foreground`):** `#A7BDAE` (`128 14% 69%`) — Cool sage mist for labels, timestamps, placeholders, and inactive navigation (`~7.0:1` on `#16341F`).
- **Text on Primary / Danger / Warning Fills:** `#0E2418` (deep pine dark text on luminous pastel-saturated dark-mode semantic fills).

#### 5. Navigation Bar & Sidebar Colors `[EXTRACTED]`
- **Customer Top Header:** `hsl(152 38% 8% / 0.90)` + `backdrop-blur-xl`, bottom hairline `hsl(152 29% 24% / 0.70)`.
- **Customer / Rider Bottom Bar:** `hsl(152 37% 15% / 0.95)` + `backdrop-blur-xl`, top border `hsl(152 29% 24% / 0.70)`. Active tab: `#7FB98A` text/stroke inside `hsl(133 26% 62% / 0.12)` pill; inactive: `#A7BDAE`.
- **Console / Admin Sidebar (`w-64`):** `bg-surface` (`#16341F`), right border `#2B4C37`. Active nav item: `bg-primary/10 text-primary`; idle: `#A7BDAE` hovering to `#203B2A` + `#EAF2EC`.

#### 6. Button Colors & Interaction States `[EXTRACTED]` / `[PROPOSED]`
- **Primary (`.btn-primary`):** Fill `#7FB98A`, text `#0E2418`. Hover `opacity-90`; Active `scale-[0.98]`.
- **Secondary (`.btn-secondary`):** Fill `hsl(133 22% 40% / 0.10)`, text `#7FB98A`, border `hsl(133 22% 40% / 0.30)`. Hover `hsl(133 22% 40% / 0.20)`.
- **Outline (`btn-outline`) `[PROPOSED]`:** Fill `#16341F`, border `1px solid #2B4C37`, text `#EAF2EC`. Hover `#203B2A`.
- **Ghost (`.btn-ghost`):** Transparent fill, text `#A7BDAE`. Hover `#203B2A` + text `#EAF2EC`.
- **Destructive:** Text `#F2A097`, hover wash `hsl(3 80% 77% / 0.10)` (or solid `#F2A097` + `#0E2418` text on confirm CTAs).

#### 7. Input Fields & Form Styling `[EXTRACTED]`
- **Base Input (`.input-base`):** Background `#16341F`, border `#2B4C37`, text `#EAF2EC`, placeholder `#A7BDAE`.
- **Focus State:** Border `#7FB98A` + soft ring `hsl(133 26% 62% / 0.20)`.
- **Autofill / Date / Native Select `[PROPOSED]`:** Declare `color-scheme: dark` when `.dark` is active so native `<select>` popups and scrollbars render dark instead of bright white.

#### 8. Border & Divider Colors `[EXTRACTED]`
- **Default Structural Border (`--border`, `--input`):** `#2B4C37` (`152 29% 24%`) — Visible without glowing; primary mechanism for surface separation in Dark Mode.
- **Hairline / Overlay Dividers:** `hsl(152 29% 24% / 0.70)` to `0.90`.

#### 9. Hover & Focus Effects `[EXTRACTED]`
- **Interactive Card Hover:** Border shifts toward `hsl(133 26% 62% / 0.40)`, background washes `hsl(133 26% 62% / 0.05)`.
- **Keyboard Focus (`:focus-visible`):** `2 px` solid `#7FB98A` (`--ring`) with `2 px` `#0E2418` (`--background`) offset.

#### 10. Shadows & Elevation `[EXTRACTED]`
In Dark Mode, **border luminance (`#2B4C37`) carries primary separation** while shadows are deepened and softened without colored neon glow:
- Dark hero / modal depth: `0 30px 70px -30px rgba(0, 0, 0, 0.70)` + top hairline highlight `inset 0 1px 0 hsl(0 0% 100% / 0.06)`.
- Standard cards remain flat on `#16341F` with `1 px solid #2B4C37` + subtle `shadow-sm`.

#### 11. Semantic Status Colors `[EXTRACTED]` / `[PROPOSED]`
- **Success (`--success` `[PROPOSED]` / `--primary` `[EXTRACTED]`):** `#7FB98A` / `#6EE7B7`-harmonized sage (`142 52% 64%`, text `#0E2418` on solid, `#7FB98A` on 12% translucent dark badge).
- **Warning (`--warning` `[EXTRACTED]`):** `#E8BE6A` (`43 76% 67%`), text on warning `#0E2418`; badge wash `hsl(43 76% 67% / 0.15)`, border `0.30`.
- **Error / Destructive (`--danger` `[EXTRACTED]` / `--destructive` `[PROPOSED]`):** `#F2A097` (`3 80% 77%`), text on danger `#0E2418`; badge wash `hsl(3 80% 77% / 0.10)`, border `0.20`.
- **Information (`--info` `[PROPOSED]`):** `#7CC4DC` (`195 57% 67%`), text on info `#0E2418`; translucent surface `hsl(195 57% 67% / 0.12)`.

#### 12. Tables, Charts & Dashboard Widgets `[EXTRACTED]` / `[PROPOSED]`
- **Tables:** Container `#16341F` (`bg-card`) + `#2B4C37` border; header band `hsl(152 30% 18% / 0.40)` with `#A7BDAE` text; row hover `hsl(152 30% 18% / 0.30)`. Exception row tint: `hsl(3 80% 77% / 0.08)` `[PROPOSED]` replacing raw `rose-950/10`.
- **Charts (`[PROPOSED]`):** Series 1 `#7FB98A`, Series 2 `#5CA678`, Series 3 `#7CC4DC`, Series 4 `#E8BE6A`, Series 5 `#A7BDAE`. Gridlines `#2B4C37`; tooltip background `hsl(152 37% 15% / 0.92)` with `#2B4C37` border.

### 4.3 Cross-Theme Contrast & Visual Restraint Rules `[EXTRACTED]`

- Body text (`foreground` / `card-foreground`) passes **WCAG 2.2 AA (>= 4.5:1)** on both `background` and `surface`/`card` in Light and Dark themes.
- Light `secondary` (`#4E9A51`, ~3.2:1 on cream, ~3.5:1 on white) and Dark `accent` (`#4E7A58`, ~3.3:1 on `#0E2418`) **must never** be used for normal-size body text or button text; restrict them to icons >= 18 px, fills, progress tracks, and borders.
- Never apply pure `#000000` backgrounds or luminous neon box-shadows (`box-shadow: 0 0 20px <bright>`).
- Never lower text opacity below `70%` to fabricate muted text; use `--muted-foreground` instead.
- Never place `primary` text on a solid `primary` fill.

---

## 5. Centralized Design Tokens

All color tokens in CSS use **space-separated HSL channel triplets** in `:root` / `.dark` so Tailwind modifiers (`bg-primary/10`, `border-border/70`) compose natively as `hsl(var(--token) / <alpha>)`.

### 5.1 Semantic Color Tokens (Light & Dark)

#### Core Existing Tokens `[EXTRACTED]` + Required Standardized Aliases `[PROPOSED]`

| CSS Token | Standard Alias `[PROPOSED]` | Light (HSL / Hex) | Dark (HSL / Hex) | Status | Semantic Purpose |
| --- | --- | --- | --- | --- | --- |
| `--background` | — | `55 27% 95%` (`#F7F5E8`) | `152 38% 8%` (`#0E2418`) | `[EXTRACTED]` | App page canvas |
| `--surface` | — | `0 0% 100%` (`#FFFFFF`) | `152 37% 15%` (`#16341F`) | `[EXTRACTED]` | Cards, sidebars, sheets, modals |
| `--surface-raised` | — | `55 33% 97%` (`#FAF9F2`) | `152 37% 18%` (`#1D4028`) | `[PROPOSED]` | Elevated control tracks & nested panels |
| `--foreground` | — | `152 20% 17%` (`#22332B`) | `128 30% 93%` (`#EAF2EC`) | `[EXTRACTED]` | Primary text & headings |
| `--card` | — | `0 0% 100%` (`#FFFFFF`) | `152 37% 15%` (`#16341F`) | `[EXTRACTED]` | Card background |
| `--card-foreground` | — | `152 20% 17%` (`#22332B`) | `128 30% 93%` (`#EAF2EC`) | `[EXTRACTED]` | Text on card |
| `--primary` | `--color-primary` | `152 54% 23%` (`#1B5E3B`) | `133 26% 62%` (`#7FB98A`) | `[EXTRACTED]` *(alias `[PROPOSED]`)* | Brand CTA, active nav, links, ring |
| `--primary-foreground` | — | `0 0% 100%` (`#FFFFFF`) | `152 38% 8%` (`#0E2418`) | `[EXTRACTED]` | Text/icons on `--primary` |
| `--secondary` | `--color-secondary` | `123 33% 46%` (`#4E9A51`) | `133 22% 40%` (`#4E7A58`) | `[EXTRACTED]` *(alias `[PROPOSED]`)* | Icons, secondary fills, progress bars |
| `--secondary-foreground` | — | `0 0% 100%` (`#FFFFFF`) | `128 30% 93%` (`#EAF2EC`) | `[EXTRACTED]` | Text on `--secondary` |
| `--accent` | — | `123 24% 71%` (`#A8C6A2`) | `133 22% 40%` (`#4E7A58`) | `[EXTRACTED]` | Subtle selected rows, highlights, soft borders |
| `--accent-foreground` | — | `152 20% 17%` (`#22332B`) | `128 30% 93%` (`#EAF2EC`) | `[EXTRACTED]` | Text on `--accent` |
| `--muted` | — | `55 20% 90%` (`#EDEADF`) | `152 30% 18%` (`#203B2A`) | `[EXTRACTED]` | Hover fills, skeletons, inactive tracks |
| `--muted-foreground` | — | `152 11% 37%` (`#53665B`) | `128 14% 69%` (`#A7BDAE`) | `[EXTRACTED]` | Secondary labels, captions, placeholders |
| `--border` | — | `46 20% 81%` (`#D9D6BF`) | `152 29% 24%` (`#2B4C37`) | `[EXTRACTED]` | Card/table/sidebar borders & dividers |
| `--input` | — | `46 20% 81%` (`#D9D6BF`) | `152 29% 24%` (`#2B4C37`) | `[EXTRACTED]` | Form input/select/checkbox borders |
| `--ring` | — | `152 54% 23%` (`#1B5E3B`) | `133 26% 62%` (`#7FB98A`) | `[EXTRACTED]` | Keyboard focus ring |
| `--success` | — | `152 54% 23%` (`#1B5E3B`) | `133 34% 64%` (`#84C490`) | `[PROPOSED]` | Positive operational & verification badges |
| `--success-foreground` | — | `0 0% 100%` (`#FFFFFF`) | `152 38% 8%` (`#0E2418`) | `[PROPOSED]` | Text on `--success` |
| `--warning` | — | `35 100% 27%` (`#8A5A00`) | `43 76% 67%` (`#E8BE6A`) | `[EXTRACTED]` | Rx flags, SLA aging cautions, DDI alerts |
| `--warning-foreground` | — | `0 0% 100%` (`#FFFFFF`) | `152 38% 8%` (`#0E2418`) | `[EXTRACTED]` | Text on `--warning` |
| `--danger` | `--destructive` | `4 69% 40%` (`#B3261E`) | `3 80% 77%` (`#F2A097`) | `[EXTRACTED]` *(alias `[PROPOSED]`)* | Errors, rejections, destructive CTAs |
| `--danger-foreground` | `--destructive-foreground` | `0 0% 100%` (`#FFFFFF`) | `152 38% 8%` (`#0E2418`) | `[EXTRACTED]` *(alias `[PROPOSED]`)* | Text on `--danger` / `--destructive` |
| `--info` | — | `197 62% 30%` (`#1D5F7A`) | `195 57% 67%` (`#7CC4DC`) | `[PROPOSED]` | Informational banners & schedule notices |
| `--info-foreground` | — | `0 0% 100%` (`#FFFFFF`) | `152 38% 8%` (`#0E2418`) | `[PROPOSED]` | Text on `--info` |

#### Chart, Aura & Navigation Tokens

| Token | Light | Dark | Status | Purpose |
| --- | --- | --- | --- | --- |
| `--aura-1` .. `--aura-4` | `152 54% 23%` -> `123 33% 46%` -> `123 24% 71%` -> `55 40% 75%` | `152 38% 8%` -> `152 37% 20%` -> `133 26% 35%` -> `133 22% 50%` | `[EXTRACTED]` | Login & hero ambient blobs |
| `--sidebar` / `--sidebar-border` | `var(--surface)` / `var(--border)` | `var(--surface)` / `var(--border)` | `[PROPOSED]` | Console/Admin fixed sidebar parity |
| `--chart-1` .. `--chart-5` | `#1B5E3B`, `#4E9A51`, `#1D5F7A`, `#8A5A00`, `#53665B` | `#7FB98A`, `#5CA678`, `#7CC4DC`, `#E8BE6A`, `#A7BDAE` | `[PROPOSED]` | Multi-series analytics charts |

---

### 5.2 Typography, Sizes, Weights & Line Heights `[EXTRACTED]`

| Role / Token | Font Family & Fallback | Weights Loaded (`index.html`) | CSS Rules |
| --- | --- | --- | --- |
| **`font-sans`** | `"IBM Plex Sans", system-ui, sans-serif` | `300, 400, 500, 600, 700` | Default body font; `font-feature-settings: "cv02", "cv03", "cv04", "cv11"` |
| **`font-heading`** | `"Bricolage Grotesque", "IBM Plex Sans", system-ui, sans-serif` | `400, 500, 600, 700, 800` | Auto-applied to `h1`, `h2`, `h3` in `@layer base`; wordmark & KPI numerals |
| **`font-mono`** | `"IBM Plex Mono", monospace` | `400, 500` | Order IDs, OTP inputs, pack sizes, timestamps, IP addresses, JSON logs |

| Scale Token | Font Size | Line Height | Weight Ladder | Usage |
| --- | --- | --- | --- | --- |
| `text-[10px]` / `text-[11px]` | `10–11 px` | `1.2–1.4` | `500–700` | Bottom tab labels, micro-badges (`Rx`, `DDI`, `DEMO`), table sub-meta `[EXTRACTED]` |
| `text-xs` | `12 px` | `16 px` (`1.33`) | `400–600` | Table cells in dense consoles, form helper/error text, card metadata |
| `text-sm` | `14 px` | `20 px` (`1.43`) | `400–600` | Primary body copy, `.btn-primary` / `.btn-secondary`, `.input-base` `[EXTRACTED]` |
| `text-base` | `16 px` | `24 px` (`1.50`) | `400–600` | Primary mobile touch inputs (`>= 16 px` recommended for iOS anti-zoom), `sm` brand mark |
| `text-lg` | `18 px` | `28 px` (`1.55`) | `600–700` | Section headers, modal headings (`font-heading`) |
| `text-xl` | `20 px` | `28 px` (`1.40`) | `600–700` | Page titles on mobile, OTP digits (`text-xl font-semibold`), `md` brand mark |
| `text-2xl` | `24 px` | `32 px` (`1.33`) | `700` | Admin/Console page titles (`font-heading`), dashboard KPI figures (`tabular-nums`) |
| `text-3xl`+ | `30–48 px` | `1.15` | `700–800` | Hero display headlines (`AmicureHero`) |

**Numeric & Tracking Rules `[EXTRACTED]`:**
- All currency values, stock numbers, counters, cart badges, and dates use `.tabular-nums` (`font-variant-numeric: tabular-nums`).
- `tracking-widest` is reserved for uppercase wordmark `"PHARMA"` (`text-xs`) and uppercase section overlines.

---

### 5.3 Spacing Scale & Layout Rhythm `[EXTRACTED]`

Base unit: **`4 px`** (`1` Tailwind spacing step). Every margin, padding, and gap snaps to multiples of 4 px:

| Context | Tailwind Classes | Pixel Equivalent |
| --- | --- | --- |
| Dense stack (nav lists) | `space-y-1` / `gap-1.5` | `4 px` / `6 px` |
| Form field groups & inline icon+label | `space-y-2` / `gap-2` | `8 px` |
| List rows, card headers | `gap-3` | `12 px` |
| Standard inputs / chips | `px-3 py-2` to `px-4 py-3` | `12×8 px` to `16×12 px` |
| Primary/Secondary buttons | `px-5 py-3` | `20×12 px` |
| Card & container spacing | `p-4 sm:p-5`, `space-y-4` to `space-y-6`, `gap-4` / `gap-6` | `16–24 px` |
| Customer horizontal gutters | `px-4 sm:px-6 lg:px-8` | `16 -> 24 -> 32 px` |
| Console / Admin main padding | `p-3 sm:p-4 lg:p-6` | `12 -> 16 -> 24 px` |

---

### 5.4 Border Radius & Shape `[EXTRACTED]`

| Token | Value | Applied To |
| --- | --- | --- |
| `rounded-card` / `rounded-lg` | **`16 px`** | `.card`, `.glass-card`, `MedicineCard`, modals (`rounded-2xl` 16 px) |
| `rounded-button` / `rounded-md` | **`12 px`** | `.btn-primary`, `.btn-secondary`, `.btn-ghost`, sidebar nav items |
| `rounded-input` / `rounded-md` | **`12 px`** | `.input-base`, `<select>`, `<textarea>`, `.otp-digit` |
| `rounded-sm` | **`8 px`** | Small status tags, checkboxes (`[PROPOSED]`), compact filter pills |
| `rounded-full` | **`9999 px`** | Badges, avatars, icon theme buttons, search bar pill, bottom nav active backdrop |
| `rounded-[28px]` | **`28 px`** | `AmicureHero` framed panel at `sm`+ viewports (`HomePage.tsx`) |

Rule: **Never use `0 px` square corners on tappable interactive controls.**

---

### 5.5 Shadows & Elevation `[EXTRACTED]` / `[PROPOSED]`

| Level | Surface | Light Mode | Dark Mode |
| --- | --- | --- | --- |
| **0 (Canvas)** | App shell background | None (`#F7F5E8`) | None (`#0E2418`) |
| **1 (Card)** | `.card`, table wrapper, stat tile | `border` (`#D9D6BF`) + `shadow-sm` | `border` (`#2B4C37`) + `shadow-sm` |
| **2 (Sticky / Nav)** | Sticky header, bottom tab bar | Bottom bar `0 -8px 24px rgba(20,40,28,0.06)` + hairline | Hairline `#2B4C37` + `backdrop-blur-xl` |
| **3 (Floating / Glass)** | `.glass-card`, dropdowns `[PROPOSED]`, tooltips `[PROPOSED]` | `shadow-lg` + `backdrop-blur-xl` + `border/50` | `shadow-lg` + `border` `#2B4C37` + `backdrop-blur-xl` |
| **4 (Modal / Hero / Toast)** | `.login-panel`, `.hero-panel`, dialogs (`shadow-2xl`) | `.login-panel`: `0 28px 70px -32px hsl(152 20% 17% / 0.24)`<br>Dialog: `shadow-2xl` | `.hero-panel`: `0 30px 70px -30px rgba(0,0,0,0.7)`<br>Dialog: `shadow-2xl` + visible `#2B4C37` border |

---

### 5.6 Animation Durations & Motion `[EXTRACTED]`

| Utility / Keyframe | Duration | Timing Function | Purpose |
| --- | --- | --- | --- |
| `duration-150` | `150 ms` | `ease-out` | Button hover/press (`active:scale-[0.98]`), input focus, switch thumb, `.otp-pop` |
| `duration-200` | `200 ms` | `ease-out` | Card hover, tab & bottom-nav active transitions |
| `duration-300` | `300 ms` | `ease-in-out` | Mobile console sidebar drawer slide, logo filter transition |
| `animate-fade-in` | `400 ms` | `ease-out` | Page/modal entrance (`opacity + translateY(8px -> 0)`) |
| `animate-slide-up` | `500 ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | List, card, bottom-sheet entrance |
| `animate-slide-in-right` | `400 ms` | `ease-out` | Side panel / toast entrance |
| `animate-bounce-in` | `500 ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | Verification / upload success affirmations |
| `animate-shimmer` | `2000 ms` | `linear` infinite | `.skeleton` gradient sweep |
| `animate-spin` / `animate-spin-slow` | `2000 ms` (slow) | `linear` infinite | `PageLoader` and button spinners |
| `aura-*` / `pulse-bar` | `2.8–14 s` | `ease-in-out` infinite | Decorative login & hero visuals only |

**Reduced Motion (`@media (prefers-reduced-motion: reduce)`):** Globally forces `animation-duration: 0.01ms !important`, `animation-iteration-count: 1 !important`, and `transition-duration: 0.01ms !important` across `*`, `::before`, `::after`.

---

### 5.7 Responsive Breakpoints & Container Dimensions `[EXTRACTED]`

| Breakpoint | Min Width | Device Class | Primary Adaptation |
| --- | --- | --- | --- |
| Base | `0 px` | Mobile (`360 px` baseline) | Single-column stack, bottom tab bar (Customer/Rider), mobile console header + drawer |
| `sm` | `640 px` | Large phone / phablet | 2-column grids, location pill visible in Customer header, hero card rounds to `28 px` |
| `md` | `768 px` | Tablet | 2–3 column grids, filters bar multi-column, Pharmacist/Console tablets usable |
| `lg` | `1024 px` | Laptop | Fixed `256 px` (`w-64`) sidebar appears (`hidden lg:flex`), mobile drawer hides, 3–4 col KPI grids |
| `xl` | `1280 px` | Desktop | Customer `max-w-7xl` (`1280 px`) container capped cleanly |
| `2xl` | `1536 px` | Wide monitor | Centered max-width preserved (`max-w-7xl` / `max-w-6xl` console containers) — never stretches infinitely |

---

### 5.8 Component Dimensions `[EXTRACTED]` / `[PROPOSED]`

| Component | Exact Dimension | Source |
| --- | --- | --- |
| Minimum Touch Target (`.touch-target`) | `>= 44 × 44 px` | `client/src/index.css` |
| Customer Top Header Height | `68 px` (`h-[4.25rem]`) | `CustomerLayout.tsx` |
| Customer Bottom Tab Bar Min Height | `72 px` (`min-h-[4.5rem]`) + `safe-area-inset-bottom` | `CustomerLayout.tsx` |
| Console / Admin Sidebar Width | `256 px` (`w-64`) | `ConsoleLayout.tsx` |
| Theme / Header Icon Button | `40 × 40 px` (or `44 × 44 px` mobile touch-target `[PROPOSED]`) | `CustomerLayout.tsx` |
| BrandLogo Mark Sizes | `28 / 36 / 48 / 64 px` (`sm/md/lg/xl`) | `BrandLogo.tsx` |
| OTP Digit Cell (`.otp-digit`) | `40 × 48 px` mobile -> `48 × 56 px` (`sm:w-12 sm:h-14`) | `client/src/index.css` |
| Medicine Thumbnail | `56 × 56 px` (`w-14 h-14`) | `MedicineCard.tsx` |
| Table Minimum Width Inside Scroll | `576 px` (`36rem`) | `client/src/index.css` |
| Standard Dialog Max Width | `512 px` (`max-w-lg`) to `576 px` (`max-w-xl`), `max-h-[90vh]` | `ProfilePage.tsx`, `RerouteSheetModal.tsx` |

---

### 5.9 Z-Index Hierarchy `[EXTRACTED]`

| Token / Class | Layer Value | Usage |
| --- | --- | --- |
| Base content | `z-0` / `z-10` | Cards, stepper nodes above connecting track |
| Sticky table headers `[PROPOSED]` | `z-20` | `<thead>` inside scrollable tables |
| Sticky app header | `z-30` | `CustomerLayout` top header |
| Bottom navigation & drawer scrim | `z-40` | `CustomerLayout` bottom bar, `ConsoleLayout` mobile scrim (`bg-black/50`) |
| Mobile drawer, modals & sheets | `z-50` | `ConsoleLayout` drawer, `PrescriptionUploader` modal, `RerouteSheetModal` |
| Toasts & critical system banners | `z-[60]` (`z-60`) | Transient toast stack (rendered above modals) |

---

### 5.10 Iconography `[EXTRACTED]` / `[PROPOSED]`

- **Standard Library:** **`lucide-react`** (`24×24` viewBox, `2 px` stroke, `strokeLinecap="round"`, `strokeLinejoin="round"`, `currentColor`).
- **Extracted Note:** Current `CustomerLayout` tabs and `ConsoleLayout` nav items use inline SVGs drawn to the exact same `24×24`, `strokeWidth="2"`, round cap/join geometry as `lucide-react`. **Rule:** New portals (`Pharmacist`, `Delivery Partner`, `Admin`) **must** import from `lucide-react` directly for maintainability while matching the existing `16 px` (inline/badges), `20 px` (nav/buttons), and `24 px` (bottom nav) scale.
- **Accessibility Rule:** Decorative icons alongside labels take `aria-hidden="true"`; icon-only buttons require `aria-label`. Zero emojis in shipped operational UI (`HomePage` greeting is the sole legacy exception; avoid emojis in new interfaces).

---

## 6. Layout Architecture & Responsive Standards

### 6.1 Shared Navigation Shells `[EXTRACTED]`

1. **Mobile-First Workspace Shell (`CustomerLayout` — Customer & Delivery Partner):**
   - Full-viewport flex column (`h-dvh min-h-0 flex-col overflow-hidden bg-background`) preventing double scrollbars.
   - Sticky top header (`h-[4.25rem]`, `z-30`, `bg-background/90 backdrop-blur-xl border-b border-border/70`) containing `BrandLogo size="sm"` on the left, zone/status pill + `ThemeToggle` on the right.
   - Scrollable `#main-content` (`.customer-scroll-area`, themed thin custom scrollbar, `pb-[calc(5rem+env(safe-area-inset-bottom))]`).
   - Bottom tab bar (`z-40`, `bg-surface/95 backdrop-blur-xl border-t border-border/70`, max 4–5 items, `44 px` touch targets, `bg-danger` badge capped at `9+`). *Note:* In existing `CustomerLayout.tsx`, the bottom bar reveals when scrolled near the bottom (`scrollHeight - 24`). For **Delivery Partner (Rider)**, keep the bottom tab bar **always pinned** (`[PROPOSED]`) so one-handed field switching never requires scrolling first.
2. **Workspace Console Shell (`ConsoleLayout` — Pharmacist, Pharmacy Staff & Admin):**
   - Desktop (`lg`+): Persistent left `w-64` `<aside>` (`bg-surface border-r border-border`) with `BrandLogo size="md"` header, vertical role-filtered `NavLink` stack (`px-3 py-2.5 rounded-button`), and pinned footer containing Theme Toggle, Logout (`text-danger`), and User/Role badge.
   - Mobile/Tablet (`< lg`): Sticky top bar (`bg-surface/80 backdrop-blur-xl border-b border-border`) with `44 px` hamburger button opening the `z-50` left slide drawer over a `z-40` `bg-black/50 backdrop-blur-sm` scrim.
   - Main container (`id="console-main-content"`): `min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3 sm:p-4 lg:p-6`. Every child inherits `min-w-0` so wide data tables scroll inside `.overflow-x-auto` instead of breaking the page width.
3. **Footer Pattern (`[EXTRACTED]` + `[PROPOSED]`):**
   - **Customer:** No heavy marketing footer (app-like bottom tab layout); statutory compliance & DPDP privacy notice lives inside `ProfilePage.tsx` (`bg-muted/30 border border-border rounded-xl`) and trust/legal footer strips on `LoginPage.tsx` / `HomePage.tsx`.
   - **Consoles:** Footer lives pinned at the bottom of the `w-64` sidebar (Theme Toggle + Log Out + signed-in User & Role card).

### 6.2 Multi-Device Responsive Behavior `[EXTRACTED]` / `[PROPOSED]`

| Viewport Tier | Width Range | Layout & Grid | Navigation | Tables & Forms | Touch & Alignment Rules |
| --- | --- | --- | --- | --- | --- |
| **Mobile** | `320–767 px` (`360 px` base) | 1-col stacks (`grid-cols-1`); full-bleed hero cards or `px-4` page padding | Bottom tab bar (Customer/Rider) or mobile header + slide drawer (Consoles) | Tables switch to stacked cards or `overflow-x-auto` (`min-width: 36rem`); full-width buttons | All controls `>= 44×44 px`, `>= 8 px` spacing between adjacent taps; zero horizontal page overflow |
| **Tablet** | `768–1023 px` (`md`) | 2-col card/filter grids (`sm:grid-cols-2`), split detail cards | Mobile drawer remains for Consoles so horizontal workspace stays spacious | Filter bars form `2×2` grid; forms max `max-w-2xl` | Comfortable `px-5`/`px-6` margins; modal max width `max-w-lg` |
| **Laptop** | `1024–1279 px` (`lg`) | Fixed `256 px` sidebar docks permanently; `grid-cols-3` / `grid-cols-4` KPI rows | Desktop sidebar visible (`lg:flex`); bottom tab bar hidden | Multi-column data tables visible cleanly inside `min-w-0` main container | Sticky `<thead>` (`[PROPOSED]`) prevents header loss on tall queues |
| **Desktop** | `>= 1280 px` (`xl`, `2xl`) | Customer `max-w-7xl`; Admin `max-w-6xl`; generous `gap-6` gutters | Fixed sidebar or top bar (`max-w-4xl` for centered focus routes like Cart/Checkout) | Full analytics charts + side-by-side detail inspector / prescription image split view | No line length > `72 ch` for prose; consistent `p-6` padding |

---

## 7. Reusable Component Library & Interaction State Matrix

### 7.1 Universal Interaction State Rules `[EXTRACTED]`

Every reusable component across Customer, Pharmacist, Rider, and Admin **must** implement all applicable states with `150 ms ease-out` transitions:

| State | Visual Specification (Light & Dark Tokenized) | Behavioral / A11y Rule |
| --- | --- | --- |
| **Default** | Theme-mapped `bg-*`, `border-*`, `text-*` tokens | Clear resting affordance without relying on hover |
| **Hover** | Fill tints (`hover:opacity-90`, `hover:bg-secondary/20`, `hover:bg-muted`, `hover:border-primary/40`) | Zero dimension shift (`no scale` on inputs/buttons at hover) |
| **Focus (`:focus-visible`)** | Global `ring-2 ring-ring ring-offset-2 ring-offset-background`; inputs `border-primary ring-2 ring-primary/20` | Visible on keyboard navigation (`Tab`), never `outline-none` without ring |
| **Active / Press** | `active:scale-[0.98]` on buttons/clickable cards | Tactile press feedback without jarring jump |
| **Selected / Active Nav** | Sidebar `bg-primary/10 text-primary`; Bottom bar `text-primary` + `bg-primary/12` pill; Tabs `border-b-2 border-primary text-primary` | Always marked via `aria-current="page"` or `aria-selected="true"` |
| **Disabled** | `opacity-50 cursor-not-allowed pointer-events-none` | Never rely on hue change alone; retain text legibility |
| **Loading** | In-button `Loader2` `animate-spin` replacing leading icon + gerund text (`"Sending..."`) `[EXTRACTED]` | Sets `disabled` + `aria-busy="true"`; blocks double submit |
| **Error / Invalid** | `border-danger` (`border-destructive`), wash `bg-danger/5` or `/10`, message `text-xs text-danger` | `aria-invalid="true"` + `aria-describedby` linked to error ID |

---

### 7.2 Core UI Component Specifications (Light, Dark & All States)

#### 1. Buttons (`.btn-primary`, `.btn-secondary`, `btn-outline` `[PROPOSED]`, `.btn-ghost`, Destructive, Icon Button)
- **Dimensions & Radius:** Standard height `~44 px` (`px-5 py-3 text-sm font-semibold rounded-button`); compact console variant `px-4 py-2 text-xs`; icon button `h-10 w-10` (or `min-h-[44px] min-w-[44px]` with `.touch-target`) `rounded-full`.
- **Light Mode -> Dark Mode & States:**

| Variant | Default (Light / Dark) | Hover | Active | Focus | Disabled | Loading | Error |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Primary** `[EXTRACTED]` | L: `#1B5E3B` bg, `#FFFFFF` text<br>D: `#7FB98A` bg, `#0E2418` text | `opacity-90` | `scale-[0.98]` | `ring-2 ring-ring ring-offset-2` | `opacity-50` | Inline spinner + gerund label + disabled | Show alert above/below CTA; revert button enabled |
| **Secondary** `[EXTRACTED]` | L: `secondary/10` bg, `#1B5E3B` text, `secondary/30` border<br>D: `secondary/10` bg, `#7FB98A` text, `secondary/30` border | `bg-secondary/20` | `scale-[0.98]` | Same `ring-2` | `opacity-50` | Spinner + disabled | Inline error banner |
| **Outline** `[PROPOSED]` | L: `#FFFFFF` bg, `#D9D6BF` border, `#22332B` text<br>D: `#16341F` bg, `#2B4C37` border, `#EAF2EC` text | `bg-muted` | `scale-[0.98]` | Same `ring-2` | `opacity-50` | Spinner + disabled | Border `danger` if inline action failed |
| **Ghost / Destructive** `[EXTRACTED]` | Transparent bg; `#53665B` (L) / `#A7BDAE` (D), or `--danger` for destructive | `bg-muted text-foreground` (`bg-danger/10` destructive) | `scale-[0.98]` | Same `ring-2` | `opacity-50` | Spinner + disabled | Toast + inline error |
| **Icon Button** `[EXTRACTED]` | L: `#FFFFFF` bg, `#D9D6BF` border, `#22332B` icon<br>D: `#16341F` bg, `#2B4C37` border, `#EAF2EC` icon | `bg-muted` | `scale-[0.98]` | Same `ring-2` | `opacity-50` | `animate-spin` icon (`RefreshCw` pattern) | Tooltip/aria error |

#### 2. Cards & Dashboard Widgets `[EXTRACTED]`
- **Standard Card (`.card`):** `rounded-card` (`16 px`), `p-4` or `p-5`, Light `#FFFFFF` + `#D9D6BF` border + `shadow-sm`; Dark `#16341F` + `#2B4C37` border + `shadow-sm`.
- **Glass Card (`.glass-card`):** `bg-surface/80 backdrop-blur-xl border border-border/50 rounded-card shadow-lg`.
- **Dashboard KPI Widget (`AdminDashboardPage`):** Title (`text-xs uppercase tracking-wider font-semibold text-muted-foreground`), top-right `32 px` (`w-8 h-8 rounded-lg`) status-tinted icon badge, `text-2xl font-bold font-heading text-foreground tabular-nums` value, bottom metric delta / drilldown link (`text-primary hover:underline`).
- **States:** Interactive cards add `hover:border-primary/40 hover:bg-primary/5`, `focus-visible` ring, `active:scale-[0.98]` (when link/clickable); **Loading** swaps internals for `.skeleton` blocks; **Error** shows inline `ErrorState` inside card bounds.

#### 3. Header, Footer, Sidebar & Navigation Bars `[EXTRACTED]`
- **Sticky Header:** `h-[4.25rem]`, `z-30`, `bg-background/90 backdrop-blur-xl border-b border-border/70` (`#F7F5E8` @ 90% in Light / `#0E2418` @ 90% in Dark).
- **Console Sidebar:** `w-64`, `bg-surface border-r border-border`. Nav items `px-3 py-2.5 rounded-button text-sm font-medium`: **Default** `text-muted-foreground`; **Hover** `bg-muted text-foreground`; **Active** `bg-primary/10 text-primary`; **Focus** `:focus-visible` ring; **Disabled** (`[PROPOSED]` locked role feature) `opacity-50`.
- **Bottom Tab Bar:** Fixed `z-40`, `bg-surface/95 backdrop-blur-xl border-t border-border/70`. **Active** `text-primary` + `bg-primary/12` pill behind `24 px` icon; **Default** `text-muted-foreground hover:text-foreground`.

#### 4. Input Fields, Textareas & OTP Inputs `[EXTRACTED]`
- **Input / Textarea:** `.input-base` (`rounded-input` 12 px, `px-4 py-3`, text `14 px` in existing CSS / **`16 px` minimum recommended for mobile touch forms** to prevent iOS auto-zoom). Textarea `min-h-[96px] resize-y`.
- **States (Light & Dark):**
  - **Default:** `bg-surface` (`#FFFFFF` L / `#16341F` D), `border-input` (`#D9D6BF` L / `#2B4C37` D), `text-foreground`, `placeholder:text-muted-foreground`.
  - **Hover:** Subtle border darken/brighten toward `muted-foreground/50` `[PROPOSED]`.
  - **Focus:** `border-primary ring-2 ring-primary/20 outline-none`.
  - **Disabled / Read-only:** `opacity-50 cursor-not-allowed` (or selectable text + `bg-muted/40` for read-only).
  - **Error:** `border-danger bg-danger/5 ring-2 ring-danger/20` + helper `text-xs text-danger` (`aria-invalid="true"`).
  - **OTP Box (`.otp-digit`):** Filled `border-primary/60 bg-primary/5`; completed `animate-otp-pop`; error `border-danger bg-danger/5 animate-bounce`.

#### 5. Select Menus & Dropdowns `[EXTRACTED]` / `[PROPOSED]`
- **Native `<select>` (`AdminAuditLogsPage` `[EXTRACTED]`):** Shares `.input-base` shell (`bg-card` / `bg-surface`, `border-border`, `rounded-input`, trailing chevron). Set `color-scheme: light` on `:root` and `color-scheme: dark` on `.dark` (`[PROPOSED]`) so OS option menus match theme.
- **Custom Dropdown Menu (`@radix-ui/react-dropdown-menu` `[PROPOSED]`):** Trigger follows `btn-outline` / `btn-ghost`; popover panel uses `.glass-card` (`bg-surface border-border shadow-lg rounded-card p-1`, `z-50`), item hover/highlight `bg-muted text-foreground`, destructive item `text-danger hover:bg-danger/10`, disabled item `opacity-50`.

#### 6. Checkboxes, Radio Buttons & Switches `[EXTRACTED]` / `[PROPOSED]`
- **Checkbox & Radio (`[PROPOSED]` standardization of native controls in `AdminMedicinesPage`, `ConsoleOrdersPage`, `SlotPicker`):** `20 × 20 px` (`h-5 w-5`) wrapped inside a `>= 44 px` clickable `<label>` row. Checkbox `rounded-sm` (8 px), Radio `rounded-full`.
  - **Unchecked:** `bg-surface border border-input`.
  - **Checked:** `bg-primary border-primary text-primary-foreground` (`#1B5E3B` L / `#7FB98A` D).
  - **Hover:** `border-primary`. **Focus:** `:focus-visible` ring. **Disabled:** `opacity-50`. **Error:** `border-danger` + group error text.
- **Switch / Toggle (`@radix-ui/react-switch` `[PROPOSED]` / spec):** Track `w-11 h-6 rounded-full`; Off `bg-muted border border-border`; On `bg-primary`; Thumb `h-5 w-5 rounded-full bg-surface shadow transition-transform duration-150`.
- **Radio Card Group (`SlotPicker` `[EXTRACTED]`):** Full-width rounded card (`rounded-xl` / `rounded-card`), Selected `border-primary bg-primary/5 ring-1 ring-primary`, Disabled `opacity-50 cursor-not-allowed bg-muted/40` with explicit availability reason text.

#### 7. Search & Filter Components `[EXTRACTED]`
- **Search Input (`SearchPage`, `HomePage`, `AdminOrdersPage`):** Leading `Search` icon (`16 px`, `text-muted-foreground`), `.input-base` (`rounded-full` on Customer Hero, `rounded-input` in forms/consoles), trailing clear `X` button (`>= 44 px` or padded touch zone) when non-empty. Debounce `250–300 ms` on live queries.
- **Filter Strip:** Responsive grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3`) inside a `.card` (`p-4`), pairing selects, text filters, and `Refresh` icon button (spins via `animate-spin text-primary` during `isFetching`).

#### 8. Tables & Pagination `[EXTRACTED]` / `[PROPOSED]`
- **Table Container:** `.card` (`overflow-hidden`), inner `overflow-x-auto` wrapper with themed thin scrollbar (`#console-main-content .overflow-x-auto`) and `table { min-width: 36rem }`.
- **Header (`<thead>`):** `bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground` (sticky top `z-20` recommended for long queues); sortable headers declare `aria-sort`.
- **Rows (`<tbody>`):** `divide-y divide-border`; Default `bg-card`; Hover `hover:bg-muted/30` (or `/50`); Selected `bg-accent/40`; Alert/Exception row `bg-danger/5` (`[PROPOSED]` replacing hardcoded `rose-*`).
- **Numeric Cells:** Right-aligned + `tabular-nums`.
- **States:** **Loading** shows centered `RefreshCw animate-spin` or `.skeleton` rows across `colSpan`; **Empty** shows centered `EmptyState`; **Error** shows inline `ErrorState` + retry button.
- **Pagination (`AdminAuditLogsPage` `[EXTRACTED]`):** Flex footer bar (`border-t border-border bg-muted/20 px-4 py-3`), `"Page X of Y (N total)"` on left; `Prev` / numbered pages / `Next` on right (`rounded-sm` / `rounded-button`, `border border-border bg-card`, active page `bg-primary text-primary-foreground`, `hover:bg-muted`, `disabled:opacity-50`). Enforce `min-h-[44px]` on mobile touch viewports.

#### 9. Status Badges `[EXTRACTED]` / `[PROPOSED]`
Base `.badge`: `inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold` (pair icon + text — never color alone):

| Semantic Variant | Light Mode | Dark Mode | Meaning |
| --- | --- | --- | --- |
| `.badge-success` `[EXTRACTED]` | `bg-primary/10 text-primary border-primary/20` | `bg-primary/15 text-primary border-primary/25` | Active, In Stock, Approved, Paid, Delivered |
| `.badge-rx` `[EXTRACTED]` | `bg-warning/15 text-warning border-warning/30` | `bg-warning/15 text-warning border-warning/30` | Prescription Required (`Rx`), Low Stock, Aging SLA (`>15m`), Demo flag |
| `.badge-danger` `[EXTRACTED]` | `bg-danger/10 text-danger border-danger/20` | `bg-danger/10 text-danger border-danger/25` | Rejected, Cancelled, Expired, Out of Stock, Failed |
| `badge-info` `[PROPOSED]` | `bg-info/10 text-info border-info/25` | `bg-info/12 text-info border-info/25` | Scheduled Slot, In Transit, System Note |
| Neutral Chip `[EXTRACTED]` | `bg-muted text-muted-foreground border-border` | `bg-muted text-muted-foreground border-border` | Unassigned filter, secondary metadata |

#### 10. Modal Windows, Bottom Sheets & Drawers `[EXTRACTED]`
- **Scrim Backdrop:** `fixed inset-0 z-50` (modals) or `z-40` (mobile sidebar), `bg-black/50` to `bg-black/60` + `backdrop-blur-sm`.
- **Modal Panel:** Centered, `bg-card border border-border rounded-card shadow-2xl max-w-lg` (`max-w-xl` for compare modals like `RerouteSheetModal`), `p-6`, `max-h-[90vh] overflow-y-auto`, `animate-fade-in`. Header has `border-b border-border pb-3` + right-aligned close icon button (`aria-label`).
- **Mobile Bottom Sheet:** `rounded-t-card animate-slide-up pb-[env(safe-area-inset-bottom)]`.
- **Keyboard & Focus:** Must set `role="dialog" aria-modal="true"`, trap focus while open, close on `Escape`, and restore focus to trigger on close. Loading/submitting disables action buttons inside modal footer (`border-t border-border pt-4`) and displays inline alert (`bg-danger/10 border-danger/20 text-danger`) on API error.

#### 11. Tooltips `[PROPOSED]`
*(Not yet implemented in `client/src/`; standardized for Pharmacist DDI severity explanations and Admin metrics):*
- Surface: Light `#22332B` (`foreground`) with `#FFFFFF` text **or** high-contrast inverted `.glass-card` (`bg-surface border-border text-foreground shadow-lg`) across both themes — choose **`.glass-card` tokenized popover (`bg-surface border-border text-foreground shadow-lg text-xs px-2.5 py-1.5 rounded-sm z-60`)** so Light & Dark never lose contrast.
- Delay: `250 ms` hover/focus show, immediate hide on `Escape`; never hide essential instructions solely inside hover-only tooltips (mobile/touch parity).

#### 12. Toast Notifications `[EXTRACTED]` / `[PROPOSED]`
- **Current Extracted Usage (`AdminPharmaciesPage`, `ConsoleInventoryPage`):** Local inline alert/toast state auto-dismissing after `3–4 s` matching the action verb (`"Approved"`, `"Onboarded"`).
- **Unified Ecosystem Standard (`@radix-ui/react-toast` + `@layer components`):** Floating container at `z-[60]`, top-right on `md`+ and top-center on mobile, `.glass-card` (`p-3.5 shadow-lg border`), semantic left border/icon (`--success`, `--warning`, `--danger`, `--info`), close `X` button (`>= 44 px`), `aria-live="polite"` (or `"assertive"` for errors), honors `prefers-reduced-motion`.

#### 13. Tabs & Segmented Controls `[EXTRACTED]`
- **Underline Tabs (Console Order Queues):** Single horizontal row (`overflow-x-auto`), `border-b border-border`, item `px-4 py-2.5 text-sm font-medium whitespace-nowrap`; **Default** `text-muted-foreground`; **Hover** `text-foreground`; **Active** `text-primary border-b-2 border-primary font-semibold`; **Focus** `:focus-visible` ring; **Disabled** `opacity-50`.
- **Segmented Pill Switch (`SlotPicker`):** Container `p-1 bg-surface-raised border border-border rounded-xl flex gap-2`; Active segment `bg-primary text-primary-foreground shadow-sm rounded-sm`; Inactive `text-muted-foreground hover:text-foreground hover:bg-surface`.

#### 14. Charts & Graphs `[PROPOSED]`
*(No charting package is installed in `client/package.json` yet; planned for Pharmacist sales/analytics & Admin KPI trends):*
- Container: Standard `.card` (`p-5`), header title (`font-heading`), period selector segmented control, explicit empty/loading `.skeleton` states (`h-56`).
- Colors strictly bind `--chart-1..5`, axes/ticks use `--muted-foreground` (`12 px font-sans tabular-nums`), gridlines use `hsl(var(--border) / 0.5)`.
- Tooltips use `.glass-card` showing exact currency (`₹`) or counts in `tabular-nums`. Always provide an accessible data summary table or `aria-label` trend summary for screen readers.

#### 15. Theme Toggle `[EXTRACTED]` / `[PROPOSED]`
- **Header Compact Toggle (`CustomerLayout`):** `40 × 40 px` (expand to `44 × 44 px` `.touch-target`) `rounded-full border border-border bg-surface text-foreground hover:bg-muted`, `aria-label` announcing action + `aria-pressed`.
- **Sidebar Toggle (`ConsoleLayout`):** Full-width `.btn-ghost` row with `16 px` Sun/Moon icon + label.
- **Settings Segmented Control (`[PROPOSED]` 3-Way Selector for `ProfilePage` & Pharmacist/Rider Settings):** Replace 2-way toggle with segmented control (`Light` / `Dark` / `System`) matching §8 so users can restore OS `"system"` tracking.

#### 16. Loading & Skeleton Components `[EXTRACTED]`
- **Skeleton (`.skeleton`):** `bg-muted rounded-md animate-shimmer` sweeping `hsl(var(--muted-foreground) / 0.15)` horizontally over `--muted`. Match target card/row dimensions (`MedicineCardSkeleton` = `56×56 px` icon box + 3 text bars inside `.card`) so CLS = `0`.
- **Spinner (`PageLoader` / inline):** `w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin` (or `Loader2` at `16–20 px`) paired with `text-sm text-muted-foreground` inside `aria-busy="true"`.
- **Empty & Error States:** Centered container inside card/table with `40–48 px` soft tinted icon circle (`bg-muted` empty / `bg-danger/10` error), 1 heading + 1 calming explanation line, and 1 primary/secondary CTA (`"Try again"`, `"Clear search"`).

---

### 7.3 Clinical & Commerce Domain Components `[EXTRACTED]`

| Component | Shared Contract Across Portals | Reference File |
| --- | --- | --- |
| **`BrandLogo`** | Sizes `sm/md/lg/xl`, `full`/`mark` variants, theme-aware filter + optional `.hero-logo-halo` | `BrandLogo.tsx` |
| **`AmicureHero`** | Gradient pulsing bars + drifting aura blobs + grain noise + trust pill + frosted search bar | `gradient-bar-hero-section.tsx` |
| **`MedicineCard`** | `56×56 px` image/pill tile, title, generic/manufacturer, `Rx`/`DDI`/`DEMO` badges, `tabular-nums` price/MRP | `MedicineCard.tsx` |
| **`OrderStatusStepper`** | 5-node horizontal progress (`Placed -> Accepted -> Packed -> Out for Delivery -> Delivered`) + negative terminal card (`REJECTED`/`CANCELLED`/`EXPIRED`) | `OrderStatusStepper.tsx` |
| **`PrescriptionUploader`** | Camera/gallery/PDF dropzone, client-side resize (`~1600 px` longest side), upload progress bar, retry error state | `PrescriptionUploader.tsx` |
| **`SlotPicker`** | Today/Tomorrow/Day+1 tabs, 2-hour express vs scheduled radio cards, full-capacity disabled state + reason | `SlotPicker.tsx` |
| **`RerouteSheetModal`** | Stock-conflict comparison modal listing alternate pharmacies (stock match, price delta, ETA) + 1-tap confirm | `RerouteSheetModal.tsx` |
| **`StockBadge` / `PaymentStatusChip` / `DdiAlert`** | Bucket-only customer/rider stock display (`In Stock`/`Low`/`Out`); payment chip separated from fulfillment status; DDI warning stating pharmacist verification coverage | Spec §6.9 / V2 Shared Contract |

---

## 8. Theme Switching Behavior

### 8.1 Current Implementation vs Standardization `[EXTRACTED]` + `[PROPOSED]`

| Mechanism | Current Implementation (`[EXTRACTED]`) | Required Ecosystem Standard (`[PROPOSED]` Completion) |
| --- | --- | --- |
| **Supported Modes** | `Theme = "light" \| "dark" \| "system"` (`theme.store.ts`) | Identical 3-mode model across all portals (`Light`, `Dark`, `System Default`) |
| **Default Value** | Currently defaults to `"light"` (`theme.store.ts` L34) | Keep `"light"` default on first visit (or adopt `"system"` intentionally across all portals — never vary per role) |
| **Persistence Key** | Zustand `persist` in `localStorage["amicure_theme"]` | Same `amicure_theme` key across Customer, Pharmacist, Rider, and Admin subdomains/ports where shared origin applies |
| **DOM Application** | `document.documentElement.classList.remove("light", "dark")` then `.add(resolved)` | Same `html.light` / `html.dark` class + update `<meta name="theme-color">` (`#F7F5E8` light / `#0E2418` dark) and `color-scheme` CSS property |
| **OS Reactivity** | `window.matchMedia("(prefers-color-scheme: dark)")` listener in `initTheme()` re-evaluates when `theme === "system"` | Keep exact listener cleanly without duplicate registration |
| **UI Controls** | Customer header icon button, Customer Profile toggle row, Console sidebar toggle button (currently 2-way `light <-> dark`) | Expose full 3-way `Light / Dark / System` control in Profile/Settings alongside quick 1-click header/sidebar flip |
| **FOUC Prevention** | **Gap:** `client/index.html` mounts React before `initTheme()` runs in `main.tsx` | **`[PROPOSED]` Anti-FOUC `<head>` Inline Script** executing synchronously before CSS/JS paint (see below) |

### 8.2 Canonical Anti-FOUC Head Script `[PROPOSED]`

Place directly inside `<head>` of every portal's `index.html` right before stylesheets/modules load:

```html
<script>
  (function () {
    try {
      var raw = localStorage.getItem("amicure_theme");
      var parsed = raw ? JSON.parse(raw) : null;
      var mode = parsed && parsed.state && parsed.state.theme ? parsed.state.theme : "light";
      var dark =
        mode === "dark" ||
        (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      var root = document.documentElement;
      root.classList.remove("light", "dark");
      root.classList.add(dark ? "dark" : "light");
      root.style.colorScheme = dark ? "dark" : "light";
    } catch (_) {}
  })();
</script>
```

### 8.3 Component Theme Compliance Rules

1. Components **must never** hardcode hex colors (`#FFFFFF`, `#000000`, `#1B5E3B`) or raw Tailwind color scales (`bg-emerald-500`, `bg-orange-100`, `text-amber-600`) inside TSX markup.
2. Every component **must** work identically under both `html.light` and `html.dark` using semantic classes (`bg-background`, `bg-surface`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `text-primary`, `text-warning`, `text-danger`, `text-success`, `text-info`).

---

## 9. Role-Specific UI/UX & Information Architecture

Every portal strictly inherits **Sections 3–8**. What differs is solely the navigation graph, dashboard composition, workflows, and data boundaries enforced by role permissions (`docs/v2/ROUTE-MAP.md`).

### 9.1 Customer Website (Primary Design Reference) `[EXTRACTED]`

- **Role:** `customer` (`/` workspace routes in `client/src/router/index.tsx`).
- **Navigation Shell:** `CustomerLayout` — Sticky top header (`BrandLogo sm`, location zone pill `Prayagraj · 211001`, circular theme toggle) + bottom tab bar (**Home**, **Orders**, **Cart** with `9+` counter badge, **Profile**).
- **Information Architecture & Screens:**
  - **`/login` (`LoginPage`):** Ambient aura background + `.login-panel` glass card + 10-digit Indian phone entry -> 6-box `.otp-digit` verification with 60 s timer and lockouts.
  - **`/` (`HomePage`):** Full-bleed `AmicureHero` (gradient bars + aura + trust pill + frosted `/search` button + Upload Rx trigger), Category shortcut grid (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`), Featured Medicines (`MedicineCard`), and Clinical Assurance 3-card strip.
  - **`/search` (`SearchPage`) & `/medicine/:id` (`MedicineDetailPage`):** Debounced medicine search, Rx/DDI badges, nearby partner pharmacy comparison (distance & ETA refined server-side via Google Routes / Haversine fallback; `etaSource` badge `"via Google Maps"` vs estimate), single-pharmacy cart lock notice.
  - **`/cart` (`CartPage`) & `/checkout` (`CheckoutPage`):** Store-locked cart quantity steppers capped at live stock buckets (`In Stock` / `Low` / `Out` — never raw counts), `PrescriptionUploader` gate when `rxRequired`, `SlotPicker` (`2-hour` Express vs Scheduled), Razorpay vs COD selector, `RerouteSheetModal` for `409` inventory conflicts.
  - **`/orders` (`OrdersPage`) & `/payment/confirm/:orderId`:** Real-time order status list with `OrderStatusStepper` (**map-free per `D7`**), separate `PaymentStatusChip`, handover PIN (V2), and cancellation/refund states.
  - **`/profile` (`ProfilePage`):** Customer identity/ID, Prayagraj delivery zone card, quick shortcuts (Orders, Cart, Upload Rx), Appearance Theme Toggle, Statutory Compliance & Privacy notice, Logout.

---

### 9.2 Pharmacist Website (Pharmacist Review + Pharmacy Console) `[EXTRACTED]` + `[PROPOSED]`

- **Roles:** `pharmacist` (clinical verification + order workflow) and `pharmacy_staff` / V2 `store_staff` (inventory + packing/dispatch — **never** Rx clinical approval or DDI acknowledgement).
- **Navigation Shell:** `ConsoleLayout` — Fixed `w-64` desktop sidebar (`hidden lg:flex`) + mobile `< lg` top bar & drawer.
- **Role-Filtered Navigation Graph:**
  1. **Dashboard** (`/console/dashboard` `[PROPOSED]`): Store-scoped operational KPIs (Pending Rx Reviews, New Orders, SLA >15 min alerts, Low-Stock SKUs, Daily Sales summary).
  2. **Order Queue** (`/console/orders` `[EXTRACTED]`): 5 canonical underline tabs (**New**, **Accepted**, **Packed**, **Out for delivery**, **Done** + All), 15 s polling, elapsed age pills (`> 15 min` warning alert), Express vs Scheduled badges, Accept / Reject (reason modal) / Pack / Dispatch actions guarded by optimistic version lock.
  3. **Prescription Queue** (`/console/prescriptions` `[EXTRACTED]` — `pharmacist` only): Split review console (`overflow-x-auto` table + zoomed Rx image/PDF viewer modal), mandatory Schedule H/H1/X & DDI safety checklist before **Approve** or **Reject** (reason required).
  4. **Medicine & Inventory Management** (`/console/inventory` `[EXTRACTED]`): Live stock table, inline stock count edits, `mark-verified` freshness stamp (`POST /api/v1/inventory/:medicineId/verify`), out-of-stock / discontinued toggles, stock alerts.
  5. **Customer Requests & Clarifications** (`/console/requests` `[PROPOSED]`): Rx re-upload requests, substitution clarifications, and urgent order triage cards using standard `.card`, `Tabs`, and `Toast`.
  6. **Sales & Analytics** (`/console/analytics` `[PROPOSED]`): Tokenized line/bar charts (`--chart-1..5`), order volume, Rx approval turnaround SLA, and category revenue using standard KPI tiles and `DataTable`.
  7. **Store Profile & Settings** (`/console/settings` `[PROPOSED]`): Pharmacy license verification readout (Form 20/21), operating hours/slot capacity config, notification preferences, 3-way Theme selector.
- **Privacy & Role Guardrails (`ROUTE-MAP.md`):** Pharmacists and store staff **never** see full customer phone numbers or exact home coordinates inside review/inventory screens; clinical Rx approval actions remain hidden/disabled for non-pharmacist staff.

---

### 9.3 Delivery Partner Website (Rider Workspace) `[PROPOSED]`

- **Role:** `rider` (planned V2 Delivery Partner portal using the identical Customer visual tokens, radius, typography, and `BrandLogo`).
- **Device & Ergonomic Priority:** **Mobile-first (`360 px` baseline), one-handed thumb ergonomics.** Bottom tab bar remains **always visible** (`fixed bottom-0 z-40`), all primary status swipe/tap buttons use `>= 48 px` height (`min-h-[48px]`) and generous horizontal spacing (`gap-3`), with high-contrast status pills legible outdoors in Light Mode and at night in Dark Mode.
- **Navigation Shell:** Mobile-first `CustomerLayout`-equivalent Rider shell (`BrandLogo sm`, online/offline duty switch in header, 3-way Theme Toggle) + 4 bottom tabs: **Dashboard**, **Deliveries**, **History**, **Profile**.
- **Information Architecture & Workflows:**
  1. **Delivery Dashboard:** Active duty toggle (`Switch` component), active trip spotlight card (`border-primary/40`), today's completed drops, pending COD cash-in-hand KPI tile (`tabular-nums`).
  2. **Assigned Orders Queue:** Segmented/underline tabs (**Assigned / Ready for Pickup**, **Out for Delivery**, **Completed**), showing Order ID (`font-mono`), store name, drop zone/landmark, slot deadline (`Express 2-Hr` warning badge vs Scheduled), and COD amount due (`₹ tabular-nums`).
  3. **Pickup & Delivery Details Screen:** Two-stage checklist card:
     - *Stage A — Pharmacy Pickup:* Store name, license/counter address, pack seal verification, **"Confirm Pickup"** (`.btn-primary`, sets `OUT_FOR_DELIVERY`).
     - *Stage B — Customer Drop:* Customer drop instructions, clickable **Navigate in Maps** deep link / embedded lightweight route preview (`[PROPOSED]` respecting `D18` / Maps provider), **4-digit Handover PIN** (`.otp-digit` styled entry or verification confirm), and **COD Collection** confirmation checkbox + amount (`PaymentStatusChip`: `COD due` -> `COD collected`).
  4. **Delivery Status Updates & Incident Reporting:** Shared `OrderStatusStepper` parity with customer view, plus **"Unable to Deliver / Report Issue"** bottom sheet modal (`[PROPOSED]`).
  5. **Delivery History & Earnings:** Filterable `DataTable` / mobile stacked cards showing payout per drop, COD reconciliation summary, timestamps in IST, and weekly chart (`--chart-1..5`).
  6. **Rider Profile & Settings:** Driver verification status, vehicle type (`TWO_WHEELER` matching Maps mode), duty preferences, 3-way Theme selector, and Logout.
- **Strict Data Minimisation (`ROUTE-MAP.md`):** Delivery Partners **must never** be shown medicine names, generic compositions, prescription images, or DDI clinical notes anywhere in the Rider UI.

---

### 9.4 Admin Dashboard `[EXTRACTED]` + `[PROPOSED]` Extensions

- **Role:** `admin` / `super_admin` (private ingress desktop console via `ConsoleLayout`).
- **Navigation & Screens:**
  1. **Overview (`/admin` — `AdminDashboardPage` `[EXTRACTED]`):** 4-col KPI row (Catalog Medicines, Partner Pharmacies, Pending Rx Queue, Active Pilot Zone `211001` badge) + Regulatory Compliance Status panel + Quick Actions + `[PROPOSED]` platform throughput charts.
  2. **Orders & Exceptions (`/admin/orders` — `AdminOrdersPage` `[EXTRACTED]`):** Filterable exception queue + `RerouteSheetModal` (`V1-805`) for transferring failed/rejected orders cleanly.
  3. **Partner Pharmacies (`/admin/pharmacies` — `AdminPharmaciesPage` `[EXTRACTED]`):** Store onboarding form, Form 20/21 license audit, Approve/Suspend actions, Staff Account provisioning modal.
  4. **Medicines Catalog (`/admin/medicines` — `AdminMedicinesPage` `[EXTRACTED]`):** Global SKU CRUD, bulk import, `rxRequired` & `ddiCovered` regulatory flags.
  5. **Audit Logs (`/admin/audit` — `AdminAuditLogsPage` `[EXTRACTED]`):** Filterable append-only audit stream (IST timestamps, role, action, entity ID, JSON payload inspector modal, pagination).
- **Strict Separation:** Admins **cannot** override pharmacist clinical Rx approvals or view customer private prescription images unless explicitly holding a scoped pharmacist credential.

---

## 10. Data Formatting, Accessibility (WCAG 2.2 AA) & Copy Guidelines

### 10.1 Data Display Standards `[EXTRACTED]`

| Data Type | Canonical Format | Rule |
| --- | --- | --- |
| **Currency** | Transported in **paise**; formatted via `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` (e.g. `₹1,249.00`) | Always `.tabular-nums`; display MRP struck-through beside selling price where discounted |
| **Dates & Time** | Stored in **UTC**; displayed in **IST (`Asia/Kolkata`)** | Relative age (`"3m ago"`) in active queues; full IST timestamp in detail/audit views |
| **Stock Visibility** | Customers & Riders see **buckets** (`In stock` / `Low` / `Out`); Pharmacy/Admin see exact integer counts | Never leak exact reserve/on-hand quantities to customers or riders |
| **IDs & Codes** | `font-mono tabular-nums`, truncated cleanly with ellipsis in dense cells (`order._id.slice(0, 10)…`) | Never break mid-character; expose full ID in detail modal/tooltip |
| **Counts & Badges** | Cart badge caps at `9+` | Status changes always combine **color + icon + text** + `aria-live` announcement |

### 10.2 Accessibility Checklist (WCAG 2.2 AA Mandatory) `[EXTRACTED]`

1. **Contrast Ratios:** Normal text `>= 4.5:1`; large text (`>= 18 px` bold or `>= 24 px`) and UI component borders/icons `>= 3.0:1` in both Light and Dark themes. Verify with `axe` in `npm run test:browser`. *(Existing `axe` contrast findings in `CartPage`, `OrdersPage`, `SearchPage`, `ProfilePage` must be resolved before new portal builds inherit them.)*
2. **Focus Management:** Visible `:focus-visible` `2 px` ring on all focusable elements; modals/drawers trap focus, close on `Escape`, and restore focus to trigger on close.
3. **Touch Targets:** Minimum **`44 × 44 px`** interactive area (`.touch-target`) with `>= 8 px` clearance between neighboring targets.
4. **Programmatic Semantics:** Single `<main>` (`id="main-content"` or `id="console-main-content"`), labelled `<nav aria-label="...">`, native HTML elements (`button`, `a`, `table`, `input`) ahead of custom `div` click handlers.
5. **Forms & Errors:** Explicit `<label>` (or `aria-label`), error descriptions wired via `aria-describedby` + `aria-invalid="true"`, live feedback via `aria-live="polite"` (or `"assertive"` on errors).
6. **Color Independence:** No status, chart series point, or validation state communicated via hue alone — pair with Lucide icon, text badge, or pattern.
7. **200% Zoom & 320 px Reflow:** Primary flows operate cleanly without overlapping labels or page-level horizontal scrollbars.

### 10.3 Content & Microcopy `[EXTRACTED]`

- Store all shared labels in [`client/src/constants/strings.ts`](../client/src/constants/strings.ts) (sentence case, calm clinical clarity, no exclamation marks in operational alerts).
- **Action-Toast Alignment:** Button verbs match confirmation toast verbs (`"Place order"` -> `"Order placed"`, `"Approve prescription"` -> `"Prescription approved"`).
- **Clinical Honesty:** Prescription review messaging explicitly says review is conducted by a **registered pharmacist** (never imply instant/AI approval).

---

## 11. Governance, Parity Matrix & Audited Inconsistencies

### 11.1 Role Parity Matrix `[EXTRACTED]`

| Design Layer | Customer | Pharmacist / Staff | Delivery Partner | Admin | Variance Rule |
| --- | --- | --- | --- | --- | --- |
| Color Tokens (Light & Dark) | ✅ Shared | ✅ Shared | ✅ Shared | ✅ Shared | **Zero variance** |
| Typography (`IBM Plex`, `Bricolage`, `Mono`) | ✅ Shared | ✅ Shared | ✅ Shared | ✅ Shared | **Zero variance** |
| Spacing (`4 px` grid), Radii (`16/12/8 px`) & Shadows | ✅ Shared | ✅ Shared | ✅ Shared | ✅ Shared | **Zero variance** |
| Motion (`150/200/300 ms`) & Reduced-Motion Guard | ✅ Shared | ✅ Shared | ✅ Shared | ✅ Shared | **Zero variance** |
| Z-Index Scale & Theme Switcher (`amicure_theme`) | ✅ Shared | ✅ Shared | ✅ Shared | ✅ Shared | **Zero variance** |
| Shared Controls (Buttons, Inputs, Badges, Modals, Tables, Toasts, Charts) | ✅ Shared | ✅ Shared | ✅ Shared | ✅ Shared | **Zero variance** |
| Navigation Chrome Style | Bottom Bar | Sidebar + Drawer | Bottom Bar (fixed mobile) | Sidebar + Drawer | *Item list & shell shape only* |
| Content, Data Visibility & Actions | Consumer | Clinical / Store | Pickup & Drop / COD | Platform Ops / Audit | *Strict role minimisation* |

### 11.2 Forbidden Variations & Change Control `[EXTRACTED]`

1. **No role-tinted palettes:** Never introduce `role === "rider" ? "bg-blue-600" : ...` or separate color accents per workspace.
2. **No duplicated tweaked components:** Parameterize existing shared components rather than cloning `.tsx` files with minor visual changes.
3. **Zero hardcoded hexes or raw Tailwind spectrum colors (`emerald-*`, `orange-*`, `blue-*`, `rose-*`):** Always map through CSS semantic tokens (`primary`, `secondary`, `success`, `warning`, `danger`, `info`, `muted`).
4. **Both-theme sign-off:** Every new component or page must pass manual & automated visual + contrast verification in **both** `html.light` and `html.dark` before merge.

### 11.3 Audited Remaining Inconsistencies in Current Codebase `[EXTRACTED]`

During inspection of `client/` (2026-12-02), the following concrete discrepancies exist between the live source files and this unified specification. They are **not** altered during this documentation-only update (per the Customer UI freeze) and should be cleaned up in dedicated token-alignment PRs:

| # | Location | Observed Discrepancy | Target Alignment |
| --- | --- | --- | --- |
| 1 | `OrderStatusStepper.tsx`, `SlotPicker.tsx`, `ProfilePage.tsx`, `CartPage.tsx`, `CheckoutPage.tsx`, `PaymentConfirmPage.tsx` | Use Tailwind classes `destructive` (`text-destructive`, `bg-destructive/5`) and `bg-surface-raised` which are **not yet defined** in `client/src/index.css` or `client/tailwind.config.cjs`. | Add `--destructive` alias (`var(--danger)`) and `--surface-raised` CSS/Tailwind tokens (Appendix A.2). |
| 2 | `MedicineCard.tsx`, `HomePage.tsx`, `AdminDashboardPage.tsx`, `AdminOrdersPage.tsx`, `AdminAuditLogsPage.tsx`, `ProfilePage.tsx`, `SearchPage.tsx` | Use raw Tailwind colors (`bg-orange-100`, `bg-amber-50`, `bg-emerald-500/10`, `bg-blue-500/10`, `bg-rose-500/10`) and `dark:text-white/...` in `HomePage` hero bar instead of `--warning`, `--success`, `--danger`, `--info`. | Replace with semantic badge/surface tokens (`.badge-rx`, `.badge-success`, `--info`). |
| 3 | `AdminPharmaciesPage.tsx` (line 717) | Uses `className="btn-outline"` even though `.btn-outline` does not exist in `client/src/index.css`. | Implement `.btn-outline` in `index.css` `@layer components` per §7.2. |
| 4 | `client/src/index.css` vs Spec §5.2 | `.input-base` renders at `text-sm` (`14 px`) while mobile anti-zoom guideline recommends `>= 16 px` (`text-base`). | Adopt `text-base sm:text-sm` for mobile touch form inputs in future component updates. |
| 5 | `client/index.html` & `theme.store.ts` | `theme.store.ts` implements `"system"` mode, **but** UI toggles are 2-way (`light`/`dark` only) and `client/index.html` lacks a synchronous anti-FOUC script before React mounts. | Add §8.2 head script + expose 3-way `Light / Dark / System` control. |
| 6 | `manifest.webmanifest` | `background_color` is `#ffffff` instead of Light canvas `#F7F5E8`. | Align `manifest.webmanifest` `background_color` to `#F7F5E8` when updating PWA metadata. |
| 7 | `scripts/browser-e2e.ts` (axe-core audit) | Existing `axe` pass logs minor/serious `color-contrast` warnings on `CartPage`, `OrdersPage`, `SearchPage`, and `ProfilePage` (`1–5` nodes per page). | Resolve `muted-foreground/70` / `orange-100` low-contrast pairs using exact AA-verified `--muted-foreground` and `--warning` tokens. |

---

## Appendix A — Canonical CSS Variables (`:root` & `.dark`)

### A.1 Currently Implemented Variables `[EXTRACTED]` (`client/src/index.css`)

```css
:root {
  /* Light mode — warm cream + forest green */
  --background: 55 27% 95%;      /* #F7F5E8 */
  --surface: 0 0% 100%;          /* #FFFFFF */
  --foreground: 152 20% 17%;     /* #22332B */
  --card: 0 0% 100%;
  --card-foreground: 152 20% 17%;

  --primary: 152 54% 23%;        /* #1B5E3B */
  --primary-foreground: 0 0% 100%;
  --secondary: 123 33% 46%;      /* #4E9A51 */
  --secondary-foreground: 0 0% 100%;
  --accent: 123 24% 71%;         /* #A8C6A2 */
  --accent-foreground: 152 20% 17%;

  --muted: 55 20% 90%;           /* #EDEADF */
  --muted-foreground: 152 11% 37%; /* #53665B */
  --border: 46 20% 81%;          /* #D9D6BF */
  --input: 46 20% 81%;
  --ring: 152 54% 23%;

  --danger: 4 69% 40%;           /* #B3261E */
  --danger-foreground: 0 0% 100%;
  --warning: 35 100% 27%;        /* #8A5A00 */
  --warning-foreground: 0 0% 100%;

  --aura-1: 152 54% 23%;
  --aura-2: 123 33% 46%;
  --aura-3: 123 24% 71%;
  --aura-4: 55 40% 75%;
}

.dark {
  /* Dark mode — deep forest */
  --background: 152 38% 8%;      /* #0E2418 */
  --surface: 152 37% 15%;        /* #16341F */
  --foreground: 128 30% 93%;     /* #EAF2EC */
  --card: 152 37% 15%;
  --card-foreground: 128 30% 93%;

  --primary: 133 26% 62%;        /* #7FB98A */
  --primary-foreground: 152 38% 8%;
  --secondary: 133 22% 40%;      /* #4E7A58 */
  --secondary-foreground: 128 30% 93%;
  --accent: 133 22% 40%;         /* #4E7A58 */
  --accent-foreground: 128 30% 93%;

  --muted: 152 30% 18%;          /* #203B2A */
  --muted-foreground: 128 14% 69%; /* #A7BDAE */
  --border: 152 29% 24%;         /* #2B4C37 */
  --input: 152 29% 24%;
  --ring: 133 26% 62%;

  --danger: 3 80% 77%;           /* #F2A097 */
  --danger-foreground: 152 38% 8%;
  --warning: 43 76% 67%;         /* #E8BE6A */
  --warning-foreground: 152 38% 8%;

  --aura-1: 152 38% 8%;
  --aura-2: 152 37% 20%;
  --aura-3: 133 26% 35%;
  --aura-4: 133 22% 50%;
}
```

### A.2 Proposed Unified Extension Block `[PROPOSED]`

Add alongside A.1 in `:root` / `.dark` and map inside `client/tailwind.config.cjs` when standardizing future portals (`Pharmacist`, `Rider`, `Admin`):

```css
:root {
  color-scheme: light;
  --color-primary: hsl(var(--primary));
  --color-secondary: hsl(var(--secondary));
  --surface-raised: 55 33% 97%;     /* #FAF9F2 */
  --success: 152 54% 23%;           /* #1B5E3B */
  --success-foreground: 0 0% 100%;
  --info: 197 62% 30%;              /* #1D5F7A */
  --info-foreground: 0 0% 100%;
  --destructive: var(--danger);
  --destructive-foreground: var(--danger-foreground);
  --chart-1: 152 54% 23%;
  --chart-2: 123 33% 46%;
  --chart-3: 197 62% 30%;
  --chart-4: 35 100% 27%;
  --chart-5: 152 11% 37%;
  --radius-card: 16px;
  --radius-button: 12px;
  --radius-input: 12px;
}

.dark {
  color-scheme: dark;
  --surface-raised: 152 37% 18%;    /* #1D4028 */
  --success: 133 34% 64%;           /* #84C490 */
  --success-foreground: 152 38% 8%;
  --info: 195 57% 67%;              /* #7CC4DC */
  --info-foreground: 152 38% 8%;
  --chart-1: 133 26% 62%;
  --chart-2: 141 30% 51%;
  --chart-3: 195 57% 67%;
  --chart-4: 43 76% 67%;
  --chart-5: 128 14% 69%;
}
```

---

## Appendix B — Token & Pattern Implementation Map `[EXTRACTED]`

| Concern | Spec Section | Source File(s) |
| --- | --- | --- |
| Color Tokens | §4, §5.1, App. A | [`client/src/index.css`](../client/src/index.css), [`client/tailwind.config.cjs`](../client/tailwind.config.cjs) |
| Fonts & Typography | §5.2 | [`client/index.html`](../client/index.html), [`client/tailwind.config.cjs`](../client/tailwind.config.cjs), `.tabular-nums` in `index.css` |
| Spacing, Radii, Elevation | §5.3–§5.5 | Tailwind 4 px grid, `theme.extend.borderRadius`, `.card`, `.glass-card`, `.login-panel`, `.hero-panel` |
| Motion & Reduced Motion | §5.6 | `theme.extend.keyframes`/`animation`, `@media (prefers-reduced-motion)` in `index.css` |
| Layout Shells & Z-Index | §5.9, §6 | [`CustomerLayout.tsx`](../client/src/layouts/CustomerLayout.tsx), [`ConsoleLayout.tsx`](../client/src/layouts/ConsoleLayout.tsx) |
| Shared Component Classes | §7.2 | `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.input-base`, `.card`, `.glass-card`, `.badge*`, `.skeleton`, `.otp-digit`, `.touch-target` |
| Domain Components | §7.3 | [`BrandLogo.tsx`](../client/src/components/BrandLogo.tsx), [`AmicureHero`](../client/src/components/ui/gradient-bar-hero-section.tsx), [`MedicineCard.tsx`](../client/src/components/MedicineCard.tsx), [`OrderStatusStepper.tsx`](../client/src/components/OrderStatusStepper.tsx), [`SlotPicker.tsx`](../client/src/components/SlotPicker.tsx), [`PrescriptionUploader.tsx`](../client/src/components/PrescriptionUploader.tsx), [`RerouteSheetModal.tsx`](../client/src/components/RerouteSheetModal.tsx) |
| Theme Persistence & Modes | §8 | [`theme.store.ts`](../client/src/store/theme.store.ts) (`amicure_theme`), `main.tsx` (`initTheme()`), [`ProfilePage.tsx`](../client/src/pages/ProfilePage.tsx) |
| Brand & Secret Guard | §3.3 | [`scripts/check-brand.mjs`](../scripts/check-brand.mjs), `npm run check-brand` |
| Shared Copy | §10.3 | [`client/src/constants/strings.ts`](../client/src/constants/strings.ts) |
