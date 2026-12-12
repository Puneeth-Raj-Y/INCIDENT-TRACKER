# Code0 Development Log — Incident Tracker

## Summary Table
| # | Phase | Activity type | What Code0 did | Files | Verified by me | My changes | Commit |
|---|-------|---------------|----------------|-------|----------------|------------|--------|
|

## Detailed Entries

### Entry 1: Phase 1 — Planning & scaffold

- **Activity type:** Planning / Architecture
- **Goal:** Create folder structure, separate package.json files, split app.js/server.js, DB config, health route, .env.example, .gitignore, and CODE0_LOG.md.
- **What I asked Code0:** Scaffold Phase 1 per spec: separate packages, ports, MONGO_URI, CORS, health endpoint.
- **What Code0 produced:**
  - `README.md`
  - `server/package.json`, `client/package.json`
  - `server/src/app.js`, `server/server.js`, `server/src/config/db.js`
  - `.env.example`, `.gitignore`
  - `CODE0_LOG.md`
- **Key logic:** app/server split lets tests import `app` without starting HTTP; fail-fast on missing `MONGO_URI`; CORS origin from CLIENT_URL.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO

### Entry 2: Improve GET /api/health to report DB status

- **Activity type:** API creation
- **Goal:** Make `GET /api/health` (and `GET /health`) report real database connection state via `mongoose.connection.readyState`, returning 200 when connected or 503 when not.
- **What I asked Code0:** Implement DB-aware health endpoint with controller + route files, no new dependencies.
- **What Code0 produced:**
  - `server/src/controllers/health.controller.js` — `getHealth()` reads `mongoose.connection.readyState`, maps via `DB_STATES` (0 disconnected, 1 connected, 2 connecting, 3 disconnecting), returns 200 `{success:true, data:{status:'ok', db:'connected', uptime:<seconds>}}` when readyState=1 else 503 `{success:false, message:'Database unavailable', data:{status:'degraded', db:<label>}}`.
  - `server/src/routes/health.routes.js` — router with `GET /` → `getHealth`, mounted at `/health` and `/api/health`.
  - `server/src/app.js` — replaced inline handlers with `healthRouter` mounted at both paths.
- **Key logic:** `readyState` is sync integer 0–3 reflecting driver state; `uptime()` gives process running seconds. 503 used because server healthy but upstream MongoDB down.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO

### Entry 3: Phase 2 — Database model & validation

- **Activity type:** Database integration / Validation & error handling
- **Goal:** Create Mongoose `Incident` model with embedded `updates` array, Zod schemas for create/edit/status-change/add-update, and reusable `validate()` middleware factory.
- **What I asked Code0:** Implement Incident model per spec (title 5–120, description max 2000, service required, severity P1–P4, status open/investigating/resolved default open, resolutionNote required when status resolved, resolvedAt auto-set, updates array, timestamps); Zod validators mirroring rules; validate middleware.
- **What Code0 produced:**
  - `server/src/models/Incident.js` — schema with embedded `updateSchema` (`_id: false`), enums with messages, indexes on `status+createdAt`, `service`, `severity`, timestamps.
  - `server/src/validators/incident.validators.js` — Zod schemas: create, edit, changeStatus, addUpdate with superRefine conditional rules.
  - `server/src/middleware/validate.js` — factory `validate(schema)` returning Express middleware; exports `validateCreate/Edit/ChangeStatus/AddUpdate`.
- **Key logic:** Mongoose = persistence truth; Zod = boundary sanitization producing `{success:false, message, errors}`. SuperRefine for cross-field rules (resolutionNote when resolving). Embedded updates simple single-document timeline.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO

### Entry 4: Phase 3 — API & error handling

- **Activity type:** API creation / Validation & error handling
- **Goal:** AppError class, asyncHandler wrapper, central error middleware (CastError/ValidationError/unknown), 404 handler, all controllers/routes except /stats, transition map.
- **What Code0 produced:**
  - `server/src/utils/AppError.js`
  - `server/src/utils/asyncHandler.js`
  - `server/src/middleware/errorHandler.js`
  - `server/src/middleware/notFoundHandler.js`
  - `server/src/utils/allowedTransitions.js` (map: open→investigating,open→resolved; investigating→resolved; resolved→investigating)
  - `server/src/controllers/incident.controller.js` (create, list, getById, edit, changeStatus, addUpdate, delete)
  - `server/src/routes/incident.routes.js`
  - Updated `server/src/app.js` (mounts /api/incidents, /api/stats, registers handlers)
- **Key logic:** Transition map as lookup not if-chain; resolvedAt lifecycle set on resolve, cleared on reopen; auto-appends to updates; asyncHandler forwards to central error middleware formatting uniform response.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO

### Entry 5: Phase 4 — /stats aggregation ($facet)

- **Activity type:** API aggregation
- **Goal:** Implement `GET /api/stats` returning `$facet` aggregation: count by status, count by severity, avg time-to-resolve (minutes, resolved only; null if none). Handle zero-resolved case.
- **What I asked Code0:** Create stats controller + route under `/api/stats`, using `Incident.aggregate($facet)`, transform facet results into plain objects, compute avg minutes from resolvedAt−createdAt diff.
- **What Code0 produced:**
  - `server/src/controllers/stats.controller.js` — async controller wrapping `getStats`:
    - Facet groups by `_id:$status` (count), `_id:$severity` (count), and computes avg duration for records where both `createdAt` and `resolvedAt` exist: `(resolvedAt − createdAt) / 60000` minutes, rounded 2dp.
    - Flattens facet docs into `{ byStatus:{open:N,...}, bySeverity:{P1:N,...}, avgTimeToResolveMinutes: <number|null> }`.
    - Returns `{ success:true, data:{ byStatus, bySeverity, avgTimeToResolveMinutes } }`.
  - `server/src/routes/stats.routes.js` — router.get('/') → getStats.
  - `server/src/app.js` — mounts `/api/stats` router.
- **Key logic:** `$facet` yields separate docs per facet; we extract fields and merge. Resolved-only duration uses both timestamps; zero resolved → facet.avgTimeToResolve yields empty → return null. Rounding 2 decimals.
- **Risks / things to double-check:** Naive subtraction assumes same timezone (dates naive UTC ISO); works here. Division by zero avoided by checking array length.
- **How to verify:**
  1. Run server with live DB.
  2. `POST /api/incidents` seeds (see seed script).
  3. `GET /api/stats` → 200, data.byStatus = {open:1,investigating:1,resolved:2}, bySeverity = {P1:2,P2:2,P3:0,P4:0}, avgTimeToResolveMinutes = 37.5.
  4. Manual check: C resolved 45 min, D resolved 30 min → (45+30)/2 = 37.5.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO

### Entry 5: Phase 4 — Stats aggregation

- **Activity type:** API aggregation
- **Goal:** Build GET /api/stats aggregation...
- **What I asked Code0:** ...
- **What Code0 produced:** ...
- **Key logic:** ...
- **Risks:** ...
- **How to verify:** ...
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO

### Entry 6: Phase 4 fix — seed.js DNS querySrv ECONNREFUSED

- **Activity type:** Debugging
- **Goal:** Fix `node seed.js` failing with `querySrv ECONNREFUSED` while `npm run dev` connects fine.
- **What I asked Code0:** Refactor seed.js to connect through the shared `config/db.js` connection function instead of calling `mongoose.connect()` itself; keep the DNS workaround (`dns.setServers`) in db.js only; disconnect and exit cleanly on success, exit 1 with a clear message on failure; explain the root cause.
- **What Code0 produced:**
  - `server/seed.js` — removed its own `mongoose.connect(uri)` call and its duplicate `MONGO_URI` presence check; now imports `connectDB` from `./src/config/db` and awaits it. Seed data unchanged (same 4 deterministic incidents). On success it disconnects and calls `process.exit(0)`; on seed-operation failure it prints `Seed failed: <message>` and exits 1. Connection failures (missing/invalid `MONGO_URI`) are handled by `connectDB()` itself, which fails fast with a clear message and exit 1.
  - `server/src/config/db.js` — unchanged in this fix; it remains the single place with `dns.setServers(['8.8.8.8', '1.1.1.1'])`; exported `connectDB` is its only export.
- **Key logic explained (root cause):** The seed script connected on its own with `mongoose.connect()`, bypassing `db.js` entirely — so the `dns.setServers(...)` workaround never ran for the seed. On this Windows machine Node's default (c-ares) DNS resolver was using an unreachable configured DNS server, so `mongodb+srv://` SRV lookups failed with `querySrv ECONNREFUSED`. `nslookup` still worked because it queries Windows' resolver directly, a different path. `npm run dev` worked because `server.js` loads `db.js`, which forces public resolvers (8.8.8.8 / 1.1.1.1) before the driver resolves SRV records. Going through the one shared `connectDB()` removes the duplicate-connection bug class: the DNS fix, the missing-`MONGO_URI` fail-fast, and the connection-failure message now exist in exactly one place, used by both the server and the seed.
- **Risks / things to double-check:**
  - The `dns.setServers` workaround is machine/network-specific insurance; on a correctly configured DNS it is harmless, but confirm it still resolves on other networks before relying on it long-term.
  - During verification an intermediate `bad auth : authentication failed` error occurred because the copied Atlas password no longer matched the cluster user — that was a credentials issue in `.env`, not a DNS/code issue; fixed by resetting the Atlas user password and updating `MONGO_URI`.
  - `connectDB()` calls `process.exit(1)` on connection failure, so in seed.js the `try/catch` only covers post-connection seed operations (delete/create) — by design.
- **How to verify:**
  1. `cd server && node seed.js` → expect `MongoDB connected` then `Seed data inserted (4 incidents).`, exit code 0 (no `querySrv ECONNREFUSED`).
  2. Start the server (`npm run dev`) and `GET http://localhost:5000/api/stats` → expect `byStatus {open:1, investigating:1, resolved:2}`, `bySeverity {P1:2, P2:2, P3:0, P4:0}`, `avgTimeToResolveMinutes: 37.5`.
  3. (Verified by the user on port 5001: returned exactly those values.)
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO
