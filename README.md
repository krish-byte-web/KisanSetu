# KisanSetu v2.0 — Responsive Farming Marketplace App & Website

> **Tagline:** Connecting Farmers to Better Markets  
> **Stack:** React 19 + TypeScript + Tailwind CSS v4 + Vite 7 + PWA (`manifest.webmanifest` + Service Worker) + Node.js HTTP/SSE + built-in SQLite (`node:sqlite` WAL mode)

---

## Plan v2.0 Improvements Applied (vs original v1.0 PDF blueprint)

1. **Responsive Dual Experience (Website + Installable Mobile App):** Full marketing landing website at `/` plus a mobile-first, installable PWA app shell with safe-area padding across phones, tablets, and desktops.
2. **Role-Based Navigation (fixed missing `Orders` & `Add` confusion):**
   - **Farmer mobile tabs:** `Home`, `Explore`, `Add (+)`, `Orders`, `Messages`
   - **Buyer mobile tabs:** `Home`, `Explore`, `Orders`, `Messages`, `Profile`
   - **Desktop:** Sticky top bar with direct access to `My Farm`, `Buyer Needs (RFQ)`, `Market Prices`, `Wishlist`, and `Admin`
3. **Simplified Authentication:** Primary login uses **Mobile Number + OTP** (local demo OTP shown on-screen since no paid SMS provider is wired). Optional Email/Password login remains available for Companies and Admin.
4. **Simplified Role Model:** `Farmer` | `Buyer` (with `buyer_type`: `company`, `wholesaler`, `retailer`, `individual`) | `Admin`.
5. **Upgraded Relational SQLite Schema (25+ tables):**
   - Added `crops` (strictly separated from public `products` listings)
   - Added `locations` (standardized LGD-style State → District → Taluka → Village master data)
   - Added `price_offers` (structured negotiation inside chat, convertible straight into orders)
   - Added `wishlists`, `buyer_requirements` (reverse RFQ marketplace), `user_blocks`, `support_tickets`, `order_status_history`, and `admin_audit_logs`
   - `payments` is **1-to-many** per order (supports advance + remaining + refund)
6. **Unit Conversion & Atomic Stock Reservation:** Orders placed in `kg` against a `quintal` listing convert automatically (`1 quintal = 100 kg`) inside a `BEGIN IMMEDIATE` SQLite transaction that updates `reserved_qty` and releases it on cancel/reject.
7. **Canonical Order State Machine:** Single unified lifecycle for Farmers, Buyers, and Admin (`pending_confirmation`, `accepted`, `partially_accepted`, `rejected`, `in_progress`, `ready_for_pickup`, `dispatched`, `completed`, `cancelled`, `disputed`, `expired`) with immutable product/price snapshots.
8. **Multilingual UI & Search:** English (`en`), हिन्दी (`hi`), and मराठी (`mr`) UI switcher **plus** crop-level multilingual search (`kanda`, `कांदा`, `haldi`, `Nashik`, etc.) and optional browser Web Speech API voice search.
9. **Low-Data & Offline Readiness:** Client-side `<canvas>` JPEG image compression before upload, `localStorage` offline draft saving on Add Listing, Low-Data Mode toggle, and Service Worker shell caching.
10. **Safeguards & Compliance:** Phone masking until accepted order, unverified vs verified organic claim labeling, server-side payment verification (`processing` until admin/server verifies), mandatory Account Deletion flow, Abuse Reporting & User Blocking, and immutable Admin Audit Trail.

---

## Run Locally

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3001** in any browser (desktop, tablet, or mobile via local LAN IP).

To run frontend dev mode with HMR alongside the API server:

```bash
# Terminal 1
npm start
# Terminal 2
npm run dev:client
```

---

## Demo Accounts (One-Tap on `/auth`)

| Role | Name | Mobile | Password (optional) |
|------|------|--------|---------------------|
| Farmer | Ramesh Patil (Nashik) | `9822011101` | `demo1234` |
| Farmer | Sunita Deshmukh (Pune Organic) | `9822011102` | `demo1234` |
| Buyer (Company) | Sahyadri Fresh Foods Pvt Ltd | `9823022201` | `demo1234` |
| Buyer (Individual) | Priya Kulkarni | `9823022204` | `demo1234` |
| Admin | KisanSetu Admin | `9999900000` (`admin@kisansetu.demo`) | `admin123` |

> **Demo honesty notes:** Mobile OTP codes display locally on-screen, payments are recorded as demo transactions (no real payment gateway charges), and mandi prices are labeled as reference data.
