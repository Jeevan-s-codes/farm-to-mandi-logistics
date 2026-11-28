**Live Demo:**https://farm-to-mandi-logistics.onrender.com/— Farm-to-Mandi Split-Load, Harvest Labor & APMC Agri-Logistics

**KisanShare** is a full-stack rural agri-logistics, multi-constraint load-pooling, harvest labor dispatch, live mandi brokerage, and direct farm-gate buyer platform built with **Spring Boot 4.2 (Java 21) + MySQL 8.4 + Flyway** and an **offline-first PWA React + Leaflet** interface covering **all 31 districts & 239 taluks of Karnataka**.

---

## 500-Farm + 200-Worker Pooling Simulation Benchmark

Running `python scripts/simulate_500_farms.py` across 4 Karnataka APMC corridors (time-aware `(APMC, slot)` grouping + DBSCAN `eps = 15 km` + Ethylene/Crush-Aware FFD + Nearest-Neighbour + 2-Opt, plus 5 km geo-matched & chained half-day harvest worker shifts):

- **Total Harvest Lots Simulated**: `500`
- **Solo Trucks Needed**: `500` (`INR 900,000` freight)
- **Pooled Trucks Needed**: `145` (`INR 261,000` freight)
- **Redundant Trips Avoided**: `355`
- **Freight Cost Reduction**: **Pooling cut freight cost by 71.0%** versus solo trucks (`INR 639,000` saved)
- **Round-Trip Distance & CO₂ Saved**: `3,716.5 km` saved (`NN + 2-Opt` saved `1,066.4 km`) • **`780.5 kg CO₂` avoided**
- **Harvest Workers Simulated**: `200` workers across `220` half-day squad shifts (`57` chained morning → afternoon double-shifts)
- **Labor Utilization Improvement**: **Worker idle time cut by 11.0%** (`1,092.5 hrs` word-of-mouth idle hrs reduced to `972.0 hrs`)

See [ALGORITHMS.md](ALGORITHMS.md) for Big-O complexity analysis.

---

## Core Architecture & Feature Modules

| Feature Module | Real-World Rural Pain Point | Core CS / Backend Concept (Spring Boot + MySQL) |
|---|---|---|
| **DBSCAN + FFD + 2-Opt** | Unfair weight-only splits & inefficient stop ordering | Time-aware `(APMC, date, slot)` DBSCAN (`15 km`), NN + 2-Opt TSP, and 80% Weight + 20% Detour cost split |
| **Ethylene & Crush Matrix** | Produce spoilage & crushing losses during mixed-crop transport | Multi-constraint bin-packing, weighted scorer (`CompatibilityScoringService`), and micro-zone stacking (`FLOOR_ZONE_A`, `TOP_RACK_C`) |
| **Immutable Fare Ledger** | Untraceable refunds when solo rides pool or farmers cancel | Append-only `fare_adjustments` table (`SOLO_TO_POOLED`, `CANCELLATION_RESPLIT`, `BACKHAUL_REBATE`, `WEIGHBRIDGE_SETTLEMENT`) |
| **Harvest Labor Squads** | Word-of-mouth labor hiring & no-shows | MySQL `workers`, `squad_requests`, `squad_assignments`, `payouts`; 5 km geo-match, chained shifts, OTP check-in/out & `₹150` no-show penalty |
| **APMC Auction Sync** | Missing morning auction slots due to multi-stop rural delays | Reverse-time scheduling (`computeReverseSchedule`), perishable cutoff lock, and Unified 1-scan APMC Entry QR |
| **Backhaul Input Delivery** | Paying round-trip fares for one-way empty return mini-trucks | Reverse logistics matching (`BackhaulOrder`) & dynamic morning fare rebating |
| **RPC Crate Custody Ledger** | Bruising losses from gunny sacks & crate theft at mandi yards | State-machine asset tracking (`HUB -> FARM -> TRUCK -> MANDI_AGENT -> RETURN_HUB`) with refundable UPI hold |
| **Standby Harvest Backfill** | Dawn under-harvests leaving trucks half-empty | 15% elastic slack buffer & event-driven fallback (`rebalanceUnderHarvest`) pulling `STANDBY` lots at 30% off |
| **Weighbridge Split & Disputes** | Disputes over estimated vs. actual load weights | Two-phase escrow settlement (`settleByWeighbridge`) + photo-evidence `dispute_tickets` |
| **IVR, SMS & Offline PWA** | Feature-phone laborers & spotty rural connectivity | `sms_notifications` log, DTMF IVR webhook (`Press 1/2`), Village Anchor proxy mode, Kannada voice input & Service Worker (`sw.js`) |

---

## Running with Docker Compose (MySQL + Flyway + Spring Boot + Swagger)

```bash
docker compose up -d --build
```

- **Live Demo (Render Deployment)**: `https://<your-render-service>.onrender.com/` _(replace with live Render URL after deploy; local PWA runs on `http://localhost:8080/`)_
- **OpenAPI / Swagger UI**: `/swagger-ui.html`
- **Flyway Migrations**: `V1__core_logistics_and_ledger.sql`, `V2__harvest_labor_squads_and_alerts.sql`, & `V3__reliability_and_kannada_alerts.sql` under `backend/src/main/resources/db/migration/`

### Local Development & Tests
```bash
# Run JUnit 5 algorithm tests
cd backend && ./mvnw test -Dtest=PoolingAlgorithmsTest

# Run 500-farm pooling benchmark
python scripts/simulate_500_farms.py
```
