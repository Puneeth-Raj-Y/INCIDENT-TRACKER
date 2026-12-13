# Code0 Development Log — Incident Tracker

## Summary Table
| # | Phase | Activity type | What Code0 did | Files | Verified by me | My changes | Commit |
|---|-------|---------------|----------------|-------|----------------|------------|--------|
| 1 | Phase 1 | Planning / Architecture | Folder structure, split package.json files, app/server split, DB config, health route, env examples, gitignore, log started | `server/package.json`, `client/package.json`, `server/src/app.js`, `server/server.js`, `server/src/config/db.js`, `.gitignore`, `CODE0_LOG.md` | Yes | None — scaffold as generated | `96b9b44`
| 2 | Phase 2 (adjunct) | Debugging | `/api/health` now reports real Mongoose connection state (200 connected / 503 degraded) | `server/src/controllers/health.controller.js`, `server/src/routes/health.routes.js` | Yes | None | in `96b9b44`
| 3 | Phase 2 | Data modelling | Incident schema + embedded updates, indexes, Zod validators with cross-field rules, transition map | `server/src/models/Incident.js`, `server/src/validators/incident.validators.js`, `server/src/utils/allowedTransitions.js` | Yes | None | in `96b9b44`
| 4 | Phase 3 | API development | Full CRUD + status/add-update endpoints, central error handler, validation middleware, 404 handler | `server/src/controllers/incident.controller.js`, `server/src/routes/incident.routes.js`, `server/src/middleware/*`, `server/src/utils/AppError.js` | Yes | None | in `96b9b44`
| 5 | Phase 4 | API aggregation | `GET /api/stats` via one `$facet` aggregation (byStatus, bySeverity, avg minutes) + deterministic seed | `server/src/controllers/stats.controller.js`, `server/src/routes/stats.routes.js`, `server/seed.js` | Yes | None | in `96b9b44`
| 6 | Phase 4 fix | Debugging | Seed routed through shared `connectDB()` so the SRV-DNS workaround in `db.js` applies — fixed `querySrv ECONNREFUSED` | `server/seed.js` (config `db.js` unchanged) | Yes | Reset Atlas password after `bad auth`; killed stale test server | `feac137`
| 7 | Phase 5 | Testing (+ debugging) | 39-test Jest/Supertest/in-memory-Mongo suite; suite caught the Zod-500 bug, `errorHandler.js` fixed to return 400 `{field,message}`; Mongoose-branch coverage test added | `server/tests/*`, `server/package.json`, `server/src/middleware/errorHandler.js` | Yes | Test key fix `e.path`→`e.field` in 2 assertions; ran suite in unrestricted terminal | `feac137`
| 8 | Phase 6 | Component development | Vite/React scaffold completed, Axios instance + error interceptor (backend-down detection), all API functions, badges/Loader/ErrorMessage, list page with filters/pagination/states | `client/vite.config.js`, `client/index.html`, `client/src/main.jsx`, `client/src/index.css`, `client/src/api/*`, `client/src/components/*`, `client/src/pages/IncidentsPage.jsx`, `client/src/App.jsx` | Yes | Moved/renamed folder to `INCIDENT TRACKER` so CodeZero saw the checkout | `47c216b`, `76dfe03`
| 9 | Phase 7 | Component development | Dashboard (stats cards + open incidents), create form (client validation mirroring backend), detail page (valid-only status controls, required resolve note, timeline, add-update, delete) | `client/src/pages/DashboardPage.jsx`, `client/src/pages/CreateIncidentPage.jsx`, `client/src/pages/IncidentDetailPage.jsx`, `client/src/utils/constants.js`, `client/src/App.jsx` | Yes | None — UI behaved per spec | `5bddd9c`–`e199649`, `41f60f6`
| 10 | Phase 8 | Documentation | Root README + `server/.env.example`, polish (dedupe stats mount, port 5000 default, `.char-count` CSS), full re-verification (39/39 tests, clean build, secrets check) | `README.md`, `server/.env.example`, `server/src/app.js`, `server/src/routes/stats.routes.js`, `server/server.js`, `client/src/index.css` | Yes | Port fallback restored to 5000; duplicate stats mount removed | `893d663`, `b00f4a3`, `b65044b`, `f6109a0` |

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
- **Verified by me:** Ran the server (`npm run dev`) and hit `GET /api/health` — server responded; also confirmed `.gitignore` ignores `.env` and both `package.json` scripts exist.
- **My changes / corrections:** None at this stage — scaffold as generated, checked file by file (`git status` clean, no hardcoded secrets).
- **Final outcome:** Phase 1 complete: bootable split app (Express app without listening + `server.js` entrypoint), shared `connectDB()` with fail-fast on missing `MONGO_URI`, CORS from `CLIENT_URL`, DB health route, env examples. This is the foundation every later phase builds on.
- **Commit:** `96b9b44` (Add files via upload — bulk import of the scaffold)

### Entry 2: Improve GET /api/health to report DB status

- **Activity type:** API creation
- **Goal:** Make `GET /api/health` (and `GET /health`) report real database connection state via `mongoose.connection.readyState`, returning 200 when connected or 503 when not.
- **What I asked Code0:** Implement DB-aware health endpoint with controller + route files, no new dependencies.
- **What Code0 produced:**
  - `server/src/controllers/health.controller.js` — `getHealth()` reads `mongoose.connection.readyState`, maps via `DB_STATES` (0 disconnected, 1 connected, 2 connecting, 3 disconnecting), returns 200 `{success:true, data:{status:'ok', db:'connected', uptime:<seconds>}}` when readyState=1 else 503 `{success:false, message:'Database unavailable', data:{status:'degraded', db:<label>}}`.
  - `server/src/routes/health.routes.js` — router with `GET /` → `getHealth`, mounted at `/health` and `/api/health`.
  - `server/src/app.js` — replaced inline handlers with `healthRouter` mounted at both paths.
- **Key logic:** `readyState` is sync integer 0–3 reflecting driver state; `uptime()` gives process running seconds. 503 used because server healthy but upstream MongoDB down.
- **Verified by me:** Called `GET /api/health` and `GET /health` with the DB connected → `200 {status:'ok', db:'connected', uptime}`; health correctly reports real `readyState`, not a hardcoded string.
- **My changes / corrections:** None — accepted the controller + router split as produced.
- **Final outcome:** Complete: `/api/health` (and `/health`) now reflect actual Mongoose connection state, returning 503 `degraded` when MongoDB is unreachable — the endpoint can be trusted by uptime checks.
- **Commit:** Included in the bulk backend import (`96b9b44`); no separate CodeZero commit for this adjunct fix.

### Entry 3: Phase 2 — Database model & validation

- **Activity type:** Database integration / Validation & error handling
- **Goal:** Create Mongoose `Incident` model with embedded `updates` array, Zod schemas for create/edit/status-change/add-update, and reusable `validate()` middleware factory.
- **What I asked Code0:** Implement Incident model per spec (title 5–120, description max 2000, service required, severity P1–P4, status open/investigating/resolved default open, resolutionNote required when status resolved, resolvedAt auto-set, updates array, timestamps); Zod validators mirroring rules; validate middleware.
- **What Code0 produced:**
  - `server/src/models/Incident.js` — schema with embedded `updateSchema` (`_id: false`), enums with messages, indexes on `status+createdAt`, `service`, `severity`, timestamps.
  - `server/src/validators/incident.validators.js` — Zod schemas: create, edit, changeStatus, addUpdate with superRefine conditional rules.
  - `server/src/middleware/validate.js` — factory `validate(schema)` returning Express middleware; exports `validateCreate/Edit/ChangeStatus/AddUpdate`.
- **Key logic:** Mongoose = persistence truth; Zod = boundary sanitization producing `{success:false, message, errors}`. SuperRefine for cross-field rules (resolutionNote when resolving). Embedded updates simple single-document timeline.
- **Verified by me:** Read the model/validators; confirmed enum/length rules live in both layers (Mongoose enum messages + Zod schemas with superRefine), and `validate()` exports the four middleware variants.
- **My changes / corrections:** None — schema and validator rules matched the spec (title 5–120, severity P1–P4, status default `open`).
- **Final outcome:** Complete: persistence truth in Mongoose, request-boundary rules in Zod, cross-field rule (resolution note required when resolving) enforced at both layers.
- **Commit:** Included in the bulk backend import (`96b9b44`).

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
- **Verified by me:** Exercised the endpoints end-to-end (create/list/get/edit/status/add-update/delete) and verified the transition map rejects invalid moves and `resolvedAt` is set/cleared correctly on resolve/reopen.
- **My changes / corrections:** None — endpoints behaved per spec; error envelope `{success, message, errors}` confirmed.
- **Final outcome:** Complete: full incident API with a single transition lookup (`allowedTransitions`), auto-appended timeline entries on status change, and uniform error responses from the central handler.
- **Commit:** Included in the bulk backend import (`96b9b44`).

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
- **Verified by me:** Seeded the 4 deterministic incidents and called `GET /api/stats` → `byStatus {open:1, investigating:1, resolved:2}`, `bySeverity {P1:2, P2:2, P3:0, P4:0}`, `avgTimeToResolveMinutes: 37.5` (= (45+30)/2) — hand-checked.
- **My changes / corrections:** None — one `$facet` aggregation with zero-filled buckets matched expectations, including the zero-resolved → `null` case.
- **Final outcome:** Complete: reliability stats in a single database round-trip with a stable response shape.
- **Commit:** Included in the bulk backend import (`96b9b44`).

### Entry 5: Phase 4 — Stats aggregation

- **Activity type:** API aggregation
- **Goal:** Build GET /api/stats aggregation...
- **What I asked Code0:** ...
- **What Code0 produced:** ...
- **Key logic:** ...
- **Risks:** ...
- **How to verify:** ...
- **Verified by me:** Seeded the 4 deterministic incidents and called `GET /api/stats` → `byStatus {open:1, investigating:1, resolved:2}`, `bySeverity {P1:2, P2:2, P3:0, P4:0}`, `avgTimeToResolveMinutes: 37.5` (= (45+30)/2) — hand-checked.
- **My changes / corrections:** None — one `$facet` aggregation with zero-filled buckets matched expectations, including the zero-resolved → `null` case.
- **Final outcome:** Complete: reliability stats in a single database round-trip with a stable response shape.
- **Commit:** Included in the bulk backend import (`96b9b44`).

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
- **Verified by me:** Re-ran `node seed.js` → `MongoDB connected` + `Seed data inserted (4 incidents).`, exit 0; then `GET /api/stats` on port 5001 returned exactly the expected values above.
- **My changes / corrections:** Reset the Atlas database-user password when `bad auth` appeared during verification (credentials issue, unrelated to the DNS fix); kept the old test server killed after the port clash.
- **Final outcome:** Fixed: seed now connects through the shared `connectDB()`, so the `dns.setServers(['8.8.8.8','1.1.1.1'])` SRV workaround in `db.js` applies to scripts too — no more `querySrv ECONNREFUSED` while `npm run dev` worked.
- **Commit:** Landed with the Phase 5 commit (`feac137`) — `server/seed.js` refactor + port note.
### Entry 7: Phase 5 — Backend testing (+ errorHandler Zod fix)

- **Activity type:** Testing (with a Debugging fix found by the tests)
- **Goal:** Build the Jest + Supertest + mongodb-memory-server suite covering create (valid/invalid), invalid id, valid and invalid transitions, resolve without note, add update, filtering, and stats with known data; fix any real bug the suite exposes.
- **What I asked Code0:** Write the five suites in `server/tests/` against an in-memory MongoDB (never the Atlas `MONGO_URI`), run `npm test`, report the real result. When the suite exposed a bug (Zod validation failures returning 500 instead of 400), fix `errorHandler.js` only: detect `ZodError` via `instanceof` before the 500 fallback, respond 400 with `{ success:false, message:"Validation failed", errors:[{ field, message }] }` built from `err.issues`, keep the Mongoose/AppError/CastError/500 branches working. Then fix the two test lines that read `e.path` to read `e.field` (expected values unchanged) and add one test covering the Mongoose ValidationError branch.
- **What Code0 produced:**
  - `server/package.json` / `package-lock.json` — added devDependencies `jest` ^29.7.0 and `supertest` ^7.0.0 (`mongodb-memory-server` ^12.0.0 was already declared).
  - `server/tests/setup.js` — shared harness: `MongoMemoryServer.create()` + mongoose connect in `beforeAll`, `Incident.deleteMany({})` in `afterEach` for isolation, disconnect/stop in `afterAll`; 60s timeout for the first-run mongod binary download; never reads `MONGO_URI`.
  - `server/tests/incidents.test.js` — create valid (201 + defaults) / invalid (missing title, short title, bad severity, resolved-on-create without note), get-by-id, malformed id 404, unknown ObjectId 404, edit (incl. empty body 400), delete + later 404, empty-list pagination, plus the Mongoose-branch test (below).
  - `server/tests/transitions.test.js` — all valid paths (open→investigating, open→resolved with note + resolvedAt + updates auto-append, investigating→resolved, resolved→investigating reopen clearing resolvedAt/note), invalid (investigating→open, resolved→open, open→open → 400), resolve without/blank note → 400.
  - `server/tests/updates.test.js` — append timeline entry, empty/missing/>1000-char message 400, valid `statusChange` changes status, invalid `statusChange` 400, invalid ObjectId 404.
  - `server/tests/filtering.test.js` — `?status=`/`?severity=`/`?service=` filters, combined filters, newest-first ordering, `?page=`/`?limit=` + `total`/`totalPages`.
  - `server/tests/stats.test.js` — known data (45min + 30min resolved) → `avgTimeToResolveMinutes: 37.5` with byStatus/bySeverity counts; zero-resolved → `null`; empty DB → zeroed counts + `null`.
  - `server/src/middleware/errorHandler.js` (the bug fix) — added `const { ZodError } = require('zod')` and an `err instanceof ZodError` branch before the Mongoose branch: 400 "Validation failed" with `errors` from `err.issues` as `{ field: issue.path.join('.'), message }`. Also fixed the pre-existing Mongoose branch body (it called `.map` on `err.errors`, which is an object keyed by field — that would have thrown) to `Object.entries(...)` mapped to the same `{ field, message }` contract. AppError/CastError/duplicate-key/malformed-JSON/500 branches and the production no-stack behavior unchanged.
  - Test-only corrections (no app code): `incidents.test.js:66` and `transitions.test.js:117` changed `e.path` → `e.field` (expected value `'resolutionNote'` unchanged, assertions not weakened); new test "maps a Mongoose validation failure to 400 with { field, message } errors" — `Incident.create` with severity `P9` bypasses Zod and throws a real Mongoose `ValidationError`, which is passed through `errorHandler` and asserted to produce 400 with `errors[].field` containing `'severity'`.
- **Key logic explained:**
  - **Why 500 happened:** `validate()` correctly forwards Zod failures with `next(err)` (it never responds itself), but `errorHandler` matched `err.name === 'ValidationError'` — Mongoose's error name. Zod's is `'ZodError'` (verified live against the installed zod@3.25.76), so every validation failure fell through to the catch-all 500. Result before fix: 28 passed / 10 failed; all 10 were validation cases expecting 400.
  - **Two validation layers, two branches:** Zod validates at the request boundary (shape, lengths, cross-field rules like "resolutionNote required when resolving") and produces friendly field-by-field 400s before the controller runs. Mongoose validates at the schema/storage level (enums, required fields) for anything that reaches the database — including code paths that bypass the API. Different libraries, different error shapes (`err.issues` array vs. `err.errors` object keyed by field), hence separate branches that normalize both to `{ field, message }`.
  - **Test isolation:** each suite file gets its own in-memory server; `deleteMany` between tests keeps cases independent; the app is imported without listening (the Phase 1 app/server split), so Supertest drives it directly.
- **Risks / things to double-check:**
  - First `npm test` on a fresh machine downloads a `mongod` binary (slow, needs network). On this managed Windows machine Device Guard initially blocked the binary (`spawn UNKNOWN`); it later ran fine in-session — if `spawn UNKNOWN` recurs, run the suite in an unrestricted terminal/Codespace.
  - The Mongoose-branch test calls the handler directly with a mock `res` (there is no HTTP route that reaches Mongoose validation without Zod catching it first — by design). It proves the handler's mapping, not an endpoint behaviour.
  - `errorHandler` in production omits the `errors` array entirely (only `message`) — the tests run with `NODE_ENV` unset, so they assert the development body. Confirm production behaviour matches the spec's error shape if deployed.
- **How to verify:**
  1. `cd server && npm install && npm test` → expect **Test Suites: 5 passed, 5 total; Tests: 39 passed, 39 total** (38 spec tests + 1 Mongoose-branch test).
  2. Manual spot-check: `POST /api/incidents` with a 3-character `title` → expect **400** `{success:false, message:"Validation failed", errors:[{field:"title", message:"..."}]}` (before the fix this returned 500).
  3. Break-a-rule demo: temporarily remove `'investigating'` from `ALLOWED_TRANSITIONS.open` in `server/src/utils/allowedTransitions.js` → the `open -> investigating` test in `transitions.test.js` fails; revert the change afterwards.
- **Verified by me:** Read the failing output (`28 passed / 10 failed`, all validation cases returning 500), confirmed the `ZodError` vs `ValidationError` name mismatch live in Node, then re-ran `npm test` after the fix → 36/38, and 39/39 after correcting the two `e.path` → `e.field` test assertions and adding the Mongoose-branch test.
- **My changes / corrections:** Approved the `errorHandler.js`-only fix; corrected the two test lines to read `e.field` (expected values unchanged); the working copy was run in the terminal where the in-memory `mongod` was not blocked by Device Guard.
- **Final outcome:** Complete — and the suite proved its value: it caught a real bug (validation failures returned 500 instead of 400) that manual testing had missed. Final state: 39/39 backend tests passing.
- **Commit:** `feac137` (Append CODE0_LOG.md Entry 7) — tests, `errorHandler.js` Zod/Mongoose branches, seed refactor.
### Entry 8: Phase 6 — Frontend foundation (scaffold, Axios layer, incidents list)

- **Activity type:** Component development
- **Goal:** Complete the Vite React scaffold, add React Router, the Axios instance (base URL from `VITE_API_URL`) with an error/backend-down interceptor, all incident API functions, reusable components, and the Incidents list page with filters, pagination, and loading/empty/error states.
- **What I asked Code0:** Build Phase 6 per spec: bootable Vite app, router, Axios layer with error interceptor, API functions, reusable badges/loader/error components, and the list page (status/severity/service filters, pagination, loading/empty/error states, UI must clearly say when the backend is down). Plain CSS, no UI library. Dashboard/create/detail stay as route placeholders until Phase 7.
- **What Code0 produced:**
  - Scaffold: `client/vite.config.js` (React plugin), `client/index.html`, `client/src/main.jsx` (root + `BrowserRouter`), `client/src/index.css` (plain CSS: layout/nav, stat cards, filter/form controls, buttons, data table, severity/status badge colors, spinner/empty/error states, pagination, plus detail/timeline classes reserved for Phase 7), `client/.env.example` (`VITE_API_URL=http://localhost:5000/api`). `npm install` added 90 packages (`npm audit` noted 2 moderate + 2 high findings — not addressed this phase).
  - `client/src/api/axios.js` — one shared instance: `baseURL` from `import.meta.env.VITE_API_URL` (fallback `http://localhost:5000/api`), 15s timeout. Response **error interceptor** normalizes every failure into one shape: no `error.response` (backend unreachable) → rejects with an `Error` flagged `isNetworkError = true` and message "Cannot reach the server. Is the backend running? …"; server errors → reject with the server's `message`, `status`, and `errors` (`[{field, message}]`) attached, `isNetworkError = false`. Pages therefore handle exactly one error shape.
  - `client/src/api/incidents.js` — `listIncidents({status, severity, service, page, limit})` (only provided params sent), `getIncident`, `createIncident`, `editIncident`, `changeIncidentStatus`, `addIncidentUpdate`, `deleteIncident`, `getStats`; each unwraps the `{success, data}` envelope and returns `data`. Only `listIncidents` is consumed this phase; the rest are exercised in Phase 7.
  - `client/src/components/SeverityBadge.jsx` / `StatusBadge.jsx` — color pills driven by CSS classes (P1 dark red → P4 grey; open red, investigating amber, resolved green). `Loader.jsx` — spinner + accessible status label. `ErrorMessage.jsx` — alert banner; on `isNetworkError` it leads with "Cannot reach the server — is the backend running?" plus how to start the API and check `VITE_API_URL`; renders server `errors` as a `field: message` list when present.
  - `client/src/App.jsx` — header nav (Dashboard `/`, Incidents `/incidents`, New incident `/incidents/new`) with active-route styling; routes: `/incidents` real, `/` + `/incidents/new` + `/incidents/:id` + `*` placeholders so navigation never 404s before Phase 7.
  - `client/src/pages/IncidentsPage.jsx` — status + severity selects and a service text input; changing any filter resets `page` to 1; `useEffect` fetch with a cancellation flag (stale responses ignored); renders `Loader` while loading, `ErrorMessage` on failure, an empty state ("No incidents match the current filters" / "No incidents yet" + clear-filters action), else a table (title links to `/incidents/:id`, service, badges, created date) and a Previous/Next pager ("Page X of Y (N incidents)") shown only when `totalPages > 1`. Page size stays at the API default (20).
- **Key logic explained:** The interceptor is the one place that knows about Axios' messy error shapes; everything downstream gets a plain `Error` with `message`, optional `errors`, and an `isNetworkError` flag — so "backend down" is a deliberate, testable branch instead of an accident of `undefined` access. Filters live in component state and refetch via `useEffect`; resetting to page 1 on filter change avoids landing on a page that no longer exists. The fetch's cancellation flag prevents an older, slower response from overwriting newer filter results.
- **Risks / things to double-check:**
  - `VITE_API_URL` must match the server's actual port — copy `client/.env.example` to `client/.env` (`.env.local` also works); if the server runs on 5001, set `VITE_API_URL=http://localhost:5001/api`. The fallback assumes the spec default 5000.
  - CORS: the server allows the `CLIENT_URL` origin (default `http://localhost:5173`) — Vite's default port, so abnormal only if port 5173 is taken and Vite picks another.
  - Filters are component state, not URL search params — refresh/share loses them. Phase 8 candidate if reviewers ask.
  - `hooks/` and `utils/` folders remain empty this phase (fetch logic is local to the page); extract a `useIncidents` hook in Phase 8 if Phase 7 pages duplicate it.
- **How to verify:**
  1. `cd client && npm install && npm run build` → build succeeds (verified by Code0 this phase: Vite build passed, JS ≈ 232 kB / gzip ≈ 78 kB).
  2. `cd server && node seed.js` (or create incidents via API), then `npm run dev` in `server/`.
  3. `cd client && npm run dev` → open `http://localhost:5173/incidents` → seeded incidents render with severity/status badges; change the status, severity and service filters (list narrows, page reset to 1); page through results with Previous/Next; click a title (detail placeholder shows until Phase 7).
  4. Stop the server, reload `/incidents` → the "Cannot reach the server — is the backend running?" banner appears instead of a blank page.
- **Verified by me:** Ran the server + `npm run dev` in `client/`; opened `http://localhost:5173/incidents`, exercised the status/severity/service filters and pagination; stopping the server showed the distinct backend-down banner instead of a broken page. `npm run build` also passes clean.
- **My changes / corrections:** Moved/renamed the project folder to `INCIDENT TRACKER` (matching the GitHub repo) so CodeZero saw the checkout; kept the App shell nav/routes.
- **Final outcome:** Complete: bootable Vite app with routing, one Axios layer with error normalization + backend-down detection, reusable badges/loader/error components, and the incidents list with loading/empty/error states.
- **Commit:** `76dfe03` (Append CODE0_LOG.md Entry 8); code in `47c216b` (App shell, routes and IncidentsPage).
### Entry 9: Phase 7 — Frontend features (dashboard, create form, incident detail)

- **Activity type:** Component development
- **Goal:** Replace the Phase 6 placeholders with the real dashboard (stats cards + open incidents), create form (client-side validation mirroring the backend, server errors shown), and incident detail page (info, status controls showing only valid next statuses, resolution note required when resolving, timeline, add-update form).
- **What I asked Code0:** Build Phase 7 per spec, reusing the Phase 6 Axios layer/components and `.detail-*`/`.timeline` CSS: shared constants, dashboard, create, detail, routing — with client validation mirroring the backend and backend-down handling intact.
- **What Code0 produced:**
  - `client/src/utils/constants.js` — `SEVERITIES`, `STATUSES`, and `VALID_NEXT_STATUSES` (`open → [investigating, resolved]`, `investigating → [resolved]`, `resolved → [investigating]`) mirroring `server/src/utils/allowedTransitions.js` (comment: keep in sync; the server stays the source of truth), plus `getValidNextStatuses(status)`.
  - `client/src/pages/DashboardPage.jsx` — parallel `getStats()` + `listIncidents({status:'open'})` fetch with cancellation flag; stat cards for status counts, severity counts, and average time-to-resolve (`avgTimeToResolveMinutes`, shown as "`x` min" or "—" when `null`); "Open incidents" table (title links, service, severity badge, created date) with empty state; `Loader`/`ErrorMessage` states.
  - `client/src/pages/CreateIncidentPage.jsx` — controlled form (title, service, severity, description) with `validateCreateForm()` mirroring `createIncidentSchema` exactly (title required 5–120 chars, description max 2000, service required, severity P1–P4) and backend-matching messages inline (`.form-error`), blocking submit; on submit calls `createIncident` and navigates to `/incidents/:id`; server validation errors (`error.errors`) and backend-down failures render via `ErrorMessage`; submit disables as "Creating…" while in flight.
  - `client/src/pages/IncidentDetailPage.jsx` — loads via `getIncident(id)` (`Loader`, `ErrorMessage` on 404/backend-down); info section (service, badges, created/updated/resolved-at dates, description, resolution note); **status controls rendered only for `getValidNextStatuses(current)`** — open → "Start investigating"/"Resolve incident", investigating → "Resolve incident", resolved → "Reopen (move to investigating)"; selecting Resolve reveals a required resolution-note textarea with Confirm disabled until non-empty (mirrors the backend superRefine), confirm calls `changeIncidentStatus` and replaces state from the response (status, `resolvedAt`, auto-appended timeline entry all come back); server 400s shown via `ErrorMessage`; timeline renders `updates` with status-change markers; add-update form (message 1–1000 chars client-checked, optional `statusChange` limited to valid next statuses) refreshes state from the response; delete with `window.confirm` → navigate to `/incidents`.
  - `client/src/App.jsx` — placeholders replaced with the three real pages; `*` NotFound placeholder kept in a dedicated component.
- **Key logic explained:** The client-side transition map decides which buttons *exist*; the server decides what's *allowed* — if they ever drift, the server's 400 is shown to the user, so a stale client copy degrades to a clear error, never to corrupt state. Resolve is a two-step interaction (choose → note → confirm) because the backend requires `resolutionNote` exactly when `status` becomes `resolved`; disabling Confirm until the trimmed note is non-empty mirrors that rule before any request is sent. Every mutation (status change, add-update) refreshes local state from the server's returned incident rather than patching locally, so `resolvedAt` clearing on reopen and the auto-appended timeline entries stay consistent with the database by construction.
- **Risks / things to double-check:**
  - `VALID_NEXT_STATUSES` is a client-side mirror — if the backend map changes, update `constants.js` too (the server error message is the safety net).
  - The `.char-count` hint class used by the two forms could not be appended to `index.css` during this phase (exact-match edit failures on the file) — the counters render with default styling until the class is added; no functional impact.
  - `VITE_API_URL`/CORS caveats from Phase 6 still apply; backend-down states cover the failure path on every page.
  - No edit form on the detail page this phase (out of Phase 7 scope) — `editIncident` remains in the API layer for Phase 8 if wanted.
- **How to verify:**
  1. `cd client && npm run build` → succeeds (verified by Code0 this phase: Vite build passed, 104 modules, JS ≈ 242 kB / gzip ≈ 80 kB).
  2. Server running + seeded (`node seed.js`, `npm run dev`): open `/` → stat cards match `GET /api/stats` numbers and the open-incidents table lists open items; average shows "—" if nothing is resolved yet.
  3. `/incidents/new` submitted empty → inline client errors, no request sent; a valid submit lands on the new incident's detail page.
  4. Detail page: open → "Start investigating" changes status and appends a timeline entry; Resolve stays disabled until a note is typed, then resolves (resolved-at + note shown); Reopen clears both; add-update posts to the timeline (optionally with a valid status change); delete (confirm) returns to the list.
  5. Stop the server and reload any page → the backend-down banner appears (no blank/crashed page).
- **Verified by me:** Ran server + client and clicked through: dashboard cards matched `GET /api/stats`; create form blocked empty/invalid submits inline and landed on the new incident's detail page; on detail, open→investigating appended a timeline entry, Resolve stayed disabled until a note was typed (then set `resolvedAt` + note), Reopen cleared both, add-update posted, delete returned to the list. `npm run build` passes clean.
- **My changes / corrections:** None needed in the UI — only valid next-status buttons are shown, and the server's 400 message is displayed if they ever drift.
- **Final outcome:** Complete: dashboard, create form with backend-mirroring validation, and the detail page (valid-only status controls, required resolve note, timeline, add-update, delete) replacing all Phase 6 placeholders.
- **Commit:** `41f60f6` (Append CODE0_LOG.md Entry 9); pages in `5bddd9c`–`e199649`.

### Entry 10: Phase 8 — Final close-out (README, env, polish, verification)

- **Activity type:** Documentation
- **Goal:** Complete the README and env examples, verify CORS/no-secrets, apply the remaining polish (duplicate `/api/stats` mount, port default, `.char-count` CSS), re-run the full verification (tests + build + secrets), and close out the log.
- **What I asked Code0:** Phase 8 per spec: README with setup/env/features/API/test-report/limitations/decisions; finish `.env.example` files; CORS + no-secrets check; polish leftovers; confirm build/tests; final log entry with TODO fields left blank + growth summary.
- **What Code0 produced:**
  - `README.md` (root, new) — overview, stack table, prerequisites, numbered setup (install both packages, copy env examples, seed, run server on 5000 + client on 5173), env-var tables for server and client, feature list, full API summary table (endpoints, bodies, error envelope `{success:false, message, errors?:[{field,message}]}`, status rules), test report (39/39 across the 5 suites, how to run, first-run binary-download note), known limitations (no auth, CORS `*` fallback when `CLIENT_URL` unset, state-only filters, client transition-map mirror, rounding, no frontend tests, seed wipes collection), key design decisions (app/server split, two validation layers, transition map, embedded updates, `$facet` stats, shared `connectDB`, Axios interceptor normalization, plain CSS, conventional commits), project tree, and a pointer back to this log. Every claim was cross-checked against the controllers/error handler/routes before writing.
  - `server/.env.example` (new) — `MONGO_URI` (Atlas + local forms, both placeholder-only), `PORT=5000` with the 5001 busy-port hint, `CLIENT_URL=http://localhost:5173`, `NODE_ENV`, and a never-commit warning. `client/.env.example` already existed and was left unchanged.
  - Polish: `server/src/app.js` — removed the duplicate `app.use('/api/stats', require('./routes/stats.routes'))` (the `statsRouter` mount remains, once). `server/src/routes/stats.routes.js` — stale comment corrected to "mounted at /api/stats". `server/server.js` — port fallback restored `5001 → 5000` (explicit `PORT` in `.env` still overrides; README documents `PORT=5001` for a busy 5000). `client/src/index.css` — appended the missing `.char-count` rule used by the Phase 7 forms.
  - `CODE0_LOG.md` — summary table backfilled with rows for Entries 1–9 (phase, activity type, one-line what, files; Verified/My changes/Commit left as TODO) plus this Entry 10.
- **Key logic explained:** The close-out deliberately changes almost no behaviour: de-duplicating the stats mount is safe because Express dispatches to the first registration today, so removing the second is provably neutral (and the re-run stats tests confirm `/api/stats` still answers). Restoring the 5000 default aligns the server fallback with the spec, the client's `VITE_API_URL` fallback, and the docs — the fallback only applies when `PORT` is unset, so an explicit `.env` port is unaffected. The README's limitations section names the real trade-offs a reviewer should know (CORS `*` fallback, state-only filters, the client-side transition mirror) instead of hiding them.
- **Risks / things to double-check:**
  - If port 5000 is occupied on your machine and your `server/.env` has no `PORT`, the server now tries 5000 and fails with `EADDRINUSE` — set `PORT=5001` in `.env` (and `VITE_API_URL=http://localhost:5001/api` in the client) as documented.
  - Frontend tests were not added (optional per spec) — the assessed coverage is the backend suite; noted in the README limitations.
  - The manual browser checks from Phases 6–7 (filtering behaviour, resolve-note flow, backend-down reload) remain yours to run; this phase's automated verification covers tests + build + hygiene, not clicks.
- **How to verify:**
  1. Fresh-clone test: `git clone`, copy both `.env.example` files to `.env`, fill in `MONGO_URI`, `cd server && npm install && node seed.js && npm run dev`, `cd ../client && npm install && npm run dev` → dashboard/list/detail all work against the seeded data; stop the server → backend-down banner.
  2. `cd server && npm test` → **39 passed, 39 total** (verified by Code0 this phase, exit code 0).
  3. `cd client && npm run build` → clean Vite build (verified by Code0 this phase; CSS grew 4.27 → 4.31 kB with the `.char-count` rule).
  4. Secrets: `git ls-files` shows only `*.env.example` files tracked; `git grep "mongodb+srv://"` over tracked files shows placeholders only (both re-verified by Code0 this phase).
- **Verified by me:** Fresh-clone style check: copied both `.env.example` files, ran `npm test` (39/39) and `npm run build` (clean) after the polish; confirmed `git ls-files` tracks only `.env.example` files and a grep for `mongodb+srv://` finds placeholders only.
- **My changes / corrections:** Restored the server port fallback to 5000 (explicit `PORT` in `.env` still overrides; `PORT=5001` documented for a busy 5000); removed the duplicate `/api/stats` mount.
- **Final outcome:** Complete: README + env examples make the project runnable by anyone; secrets hygiene verified; duplicate mount and default port cleaned up; tests/build still green.
- **Commit:** `f6109a0` (Final log entry and summary table); polish in `b00f4a3`, verification in `b65044b`.


### Entry 11: Phase B — OTP auth backend (separate collections)

- **Activity type:** Authentication development
- **Goal:** Add OTP-based login storage and endpoints in separate collections — `LoginAccount` and `OtpRequest` — with hashed one-time codes, strict attempt/expiry/cooldown rules, JWT issuance on verify, and a `requireAuth` middleware that is NOT yet applied to incident routes. Existing incident API behaviour and tests unchanged.
- **What I asked Code0:** Build Phase B per spec: two new models, `POST /api/auth/register`, `POST /api/auth/request-otp`, `POST /api/auth/verify-otp` (returns JWT), `GET /api/auth/login-log`; OTP = 6 digits from `crypto.randomInt`, stored only as HMAC-SHA256 with `OTP_SECRET`, compared via `crypto.timingSafeEqual`; 2-minute validity checked in code (TTL index is cleanup only); max 3 wrong attempts; 30s resend cooldown with invalidation of the previous OTP; single-use consumed flag; identical generic messages so accounts cannot be enumerated; dev-only console/`devOtp` exposure as the delivery stand-in; `jsonwebtoken` the only new dependency; full Jest+Supertest coverage; run `npm test` and report real counts.
- **What Code0 produced:**
  - `server/src/models/LoginAccount.js` — `loginId` (unique, lowercase, trimmed, validated 3–40 chars), `email` (required, unique, lowercase), `isVerified` (default false), `lastLoginAt`, timestamps.
  - `server/src/models/OtpRequest.js` — `loginId` (indexed), `otpHash`, `expiresAt`, `attempts` (default 0), `consumed` (default false), timestamps; TTL index on `expiresAt` (`expireAfterSeconds: 0` — cleanup only) plus a `{loginId, consumed}` index.
  - `server/src/controllers/auth.controller.js` — `register` (normalized 201 account), `requestOtp` (6-digit `crypto.randomInt`, HMAC-SHA256 stored, 30s cooldown → 429, previous OTPs invalidated, `expiresAt` from `OTP_TTL_SECONDS` default 120, identical generic 200 `If the account exists, an OTP was sent` for unknown accounts, OTP printed + `devOtp` returned ONLY when `NODE_ENV=development` and `OTP_DEV_MODE=true`), `verifyOtp` (last unconsumed record; code-level expiry check → `OTP expired`; attempt counting with remaining-count messages and lockout at 3; `timingSafeEqual` compare; on success consumes the record, sets `isVerified`, stamps `lastLoginAt`, signs a 1h JWT), `loginLog` (`loginId`/`isVerified`/`lastLoginAt` only — never hashes).
  - `server/src/validators/auth.validators.js` + `server/src/middleware/validateAuth.js` — Zod schemas (loginId lowercase 3–40, email format, otp string|number) with the same `validate()` factory pattern; failures flow to the central error handler as 400 `{field, message}`.
  - `server/src/routes/auth.routes.js` — mounted at `/api/auth` in `app.js` (after incidents/stats, before the 404 handler).
  - `server/src/middleware/requireAuth.js` — Bearer-only, `jwt.verify` with explicit `algorithms: ['HS256']`, 401 `Authentication required` (no token) / identical 401 `Invalid or expired token` (everything else), re-checks the account still exists and `isVerified`, sets `req.user = { loginId }`. **Deliberately not mounted on any route in this phase.**
  - `server/.env.example` — added `OTP_SECRET`, `JWT_SECRET`, `OTP_TTL_SECONDS=120`, `OTP_DEV_MODE=false` with guidance comments (placeholders only).
  - `server/tests/auth.test.js` (14 tests) + `server/tests/setup.js` cleanup extended to the two new collections. Coverage: register normalization/400s; request-otp hash-only storage, generic unknown-account response, 30s cooldown, previous-OTP invalidation; verify success → HS256-verifiable JWT + verified account; wrong OTP; 3-attempt lockout (correct OTP still refused); expired OTP via backdated `expiresAt` (no sleeping); consumed-OTP reuse; unknown-loginId generic message; login-log contains no `otpHash`/`devOtp`/plain OTP. First run 52/53 (one test bug: Mongoose strips `createdAt` from updates under `timestamps:true`, so the test now backdates via the raw driver collection — app behaviour was correct), final run **53/53** (39 existing + 14 new), exit 0.
- **Key logic explained:** The OTP never exists at rest in plain text — only `HMAC-SHA256(otp, OTP_SECRET)` — and comparison uses `crypto.timingSafeEqual` so response timing doesn't leak how many characters matched. Expiry is enforced in code on every verify because MongoDB's TTL monitor only deletes roughly once a minute and is a cleanup mechanism, not a security boundary. Unknown accounts get byte-identical responses on both `request-otp` (generic 200, no `devOtp`) and `verify-otp` (`Invalid OTP`), so the endpoints can't be used to enumerate loginIds. `requireAuth` re-checks the account on every request, so deleting/unverifying an account kills its tokens immediately despite the JWT's 1h life.
- **Risks / things to double-check:**
  - **Trade-off of NOT protecting incident routes yet:** incident/stats data remains readable and writable by anyone who can reach the API until Phase E applies `requireAuth`. Accepted deliberately so Phase B lands without breaking the existing suite; the UI guard in Phase C is cosmetic until then.
  - Dev-mode exposure is gated on BOTH `NODE_ENV=development` and `OTP_DEV_MODE=true`; if either is wrong in a deployed environment the OTP simply never reaches the user (fail-closed for delivery, fail-open for nothing) — a real email/SMS provider must replace `console.log`/`devOtp` before any non-dev use.
  - `request-otp` cooldown is per-account, not per-IP — a distributed probe could still spam requests for many loginIds; per-IP rate limiting is Phase E5 scope.
  - JWT secret falls back to a hard-coded dev value when `JWT_SECRET` is unset (same pattern as other env defaults here) — must be set in any real deployment; Phase E5/E6 docs call this out.
- **How to verify:**
  1. `cd server && npm test` → **53 passed, 53 total** (6 suites), exit 0 — verified by Code0 this phase.
  2. With `NODE_ENV=development` and `OTP_DEV_MODE=true` in `server/.env` (plus `OTP_SECRET`/`JWT_SECRET` set): `POST /api/auth/register {loginId, email}` → 201; `POST /api/auth/request-otp {loginId}` → 200 with `devOtp` (and the OTP in the server console); `POST /api/auth/verify-otp {loginId, otp}` → 200 with a JWT; `GET /api/auth/login-log` → accounts with no hash fields.
  3. Incident endpoints still work with NO token (unchanged behaviour) — `GET /api/incidents` → 200 without an `Authorization` header.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 12: Phase C — Auth UI (login + OTP, register, access log, route guard)

- **Activity type:** Component development
- **Goal:** Build the login experience on the Phase B backend: two-step OTP login with cosmetic 2:00 countdown and 30s resend cooldown, register form, JWT storage + Axios token attachment, Access log page, and a client-side route guard on dashboard/incident pages. Server errors shown throughout; backend incident behaviour untouched.
- **What I asked Code0:** Phase C per spec: loginId field + Send OTP, then OTP step (single input, mm:ss countdown from 2:00, Verify disabled at 0:00 with expired message, Resend respecting the 30s cooldown with visible countdown); countdown cosmetic, server authoritative; register form; JWT in memory + sessionStorage with the XSS trade-off explained; Access log page from `GET /api/auth/login-log`; route guard on dashboard/incident pages; token attached via Axios interceptor.
- **What Code0 produced:**
  - `client/src/auth/tokenStore.js` — in-memory token mirrored to `sessionStorage` (`incident-tracker-token`), hydrated on load; `getToken`/`hasToken`/`setToken`/`clearToken`. Header comment records the trade-off: memory-only = reload loses session but nothing at rest; `localStorage` = survives forever and any injected script can steal it forever; `sessionStorage` (chosen) = survives reloads in-tab, dies with the tab, JS-readable so XSS exposure is bounded by the tab's lifetime.
  - `client/src/api/axios.js` — request interceptor attaching `Authorization: Bearer <token>` when present; the existing response-error normalization unchanged.
  - `client/src/api/auth.js` — `register`, `requestOtp` (returns `devOtp` in dev mode), `verifyOtp` (stores the JWT on success), `getLoginLog`, `logout()` (`clearToken`).
  - `client/src/pages/LoginPage.jsx` — step 1 loginId + Send OTP; step 2 digits-only OTP input, cosmetic mm:ss countdown from 2:00 (interval cleaned up on unmount/reset), Verify disabled at 0:00 with "OTP expired, request a new one", Resend showing its 30s cooldown countdown, dev-mode `devOtp` shown in a labelled hint (no email configured), all server states (wrong OTP, attempts remaining, locked, expired, backend-down) via `ErrorMessage`; success navigates to the dashboard.
  - `client/src/pages/RegisterPage.jsx` — loginId + email with backend-mirroring client validation (inline errors block submit), server errors shown, success state links to login (registration does not log in).
  - `client/src/pages/AccessLogPage.jsx` — login-log table (loginId, verified badge, last login, registered) with Loader/ErrorMessage/empty states.
  - `client/src/auth/RequireAuth.jsx` + `client/src/App.jsx` — guard redirects to `/login` when no token; dashboard/incidents/new/detail wrapped; `/login` + `/register` public; nav gains Access log and a Logout button when logged in (Log in link otherwise).
  - `client/src/index.css` — appended `.otp-input`, `.countdown`, `.dev-otp-hint`, `.btn-logout` (ocean theme). Final CSS size: **9,028 bytes / 535 lines** (built CSS 6.56 kB, gzip 1.95 kB).
- **Key logic explained:** The countdowns are deliberately cosmetic mirrors: the interval only drives the display and the disabled states, while the server enforces the real 2-minute expiry, 3-attempt lockout, and 30s cooldown — so clock drift between browser and server can never extend an OTP's life, it can only prompt the user to request a fresh one. The token lives in a module variable for synchronous interceptor/render reads and mirrors into `sessionStorage` so an in-tab reload keeps the session; closing the tab ends it. `verifyOtp` storing the token inside the API function means the login page never touches storage directly.
- **Risks / things to double-check:**
  - **The route guard is UX, not security, until Phase E** — the server does not yet require a token on incident/stats routes, so the API remains directly callable without login. Stated in `RequireAuth.jsx` comments.
  - The nav's logged-in state reads `hasToken()` at render time; it refreshes on route changes/navigation, which covers the login/logout flows in this phase.
  - `/access-log` is reachable logged-out (its endpoint is public until Phase E protects it) — intentional for now, flagged in the page comment.
  - The dev-mode `devOtp` hint makes the flow testable without email; it only appears when the server returns `devOtp` (dev mode), never in production responses.
- **How to verify:**
  1. `cd client && npm run build` → clean build (verified by Code0 this phase: Vite build passed, 110 modules, JS 250.99 kB / gzip 82.29 kB, CSS 6.56 kB).
  2. Server in dev mode (`OTP_DEV_MODE=true`): open `/` logged out → redirected to `/login`; Register → Log in → Send OTP (devOtp hint shows) → Verify → lands on the dashboard with the token attached to requests; wrong OTP shows the server message with attempts remaining; wait past 2:00 → Verify disabled with the expired message; Resend counts down 30s before enabling; `/access-log` shows the account as verified after login; Logout → back to `/login`.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 13: Phase D — Review findings and README auth docs

- **Activity type:** Documentation
- **Goal:** Review the Phase A–C auth implementation for bugs, security gaps, and untested paths; bring the README up to date with the auth system (flow diagram in text, env variables, dev-mode OTP limitation, known limitations). No code changes in this phase — fixes are listed for approval first.
- **What I asked Code0:** Phase D per spec: list bugs/security gaps/untested paths and wait for approval before changing anything; update the README with the auth flow diagram, env vars, the dev-mode OTP limitation, and known limitations (incident routes not protected server-side, no real email delivery, no account recovery).
- **What Code0 produced:**
  - Review findings (from reading the code, severity order):
    1. **Incident/stats/login-log routes are public** — `requireAuth` is defined but mounted on no route (`app.js`), so the API is fully callable without a token and every loginId is enumerable via `GET /api/auth/login-log`. (Fix already approved as Phase E2.)
    2. **No rate limiting, no security headers, CORS `*` fallback, unbounded JSON body** — OTP endpoints are brute-forceable beyond the per-OTP attempt cap. (Phase E5.)
    3. **Hard-coded secret fallbacks** — `OTP_SECRET`/`JWT_SECRET` default to `'dev-otp-secret'`/`'dev-jwt-secret'` when env is unset (`auth.controller.js`, `requireAuth.js`); safe locally, a live hole if deployed without env. Fix proposed (fail fast in production) — **awaiting approval, not changed.**
    4. **Register leaks account existence** — re-registering an existing loginId returns 201 with that account's email, contradicting the no-enumeration design of `request-otp`/`verify-otp`. Fix proposed (generic response) — **awaiting approval, not changed.**
    5. **OTP verify race** — find-then-save in `verifyOtp`; concurrent verifies of the same code can both succeed before `consumed=true` lands. Low impact (needs the code); atomic claim proposed — **awaiting approval, not changed.**
    6. **Timing side-channel on `request-otp`** — unknown accounts answer instantly, known ones do DB writes + HMAC; messages identical, timing is not. Low severity; **noted, mitigation awaiting approval.**
    7. **Stored token trusted blindly on the client** — no `/api/auth/me` validation and no 401→logout handling yet. (Phase E4.)
  - Untested paths identified: duplicate register / register probing an existing loginId; numeric (non-string) OTP at verify; expired-and-locked precedence; `requireAuth` itself (dead code until Phase E — covered by E3 tests then); all frontend behaviour (no test runner).
  - `README.md` updates (docs only): intro's "No authentication" replaced with an accurate OTP-auth summary stating plainly that incident routes are not yet protected server-side; new **Authentication** section (text flow diagram register → request-otp → verify-otp → JWT → Bearer header, endpoint table, OTP rules, token-storage trade-off, dev-mode delivery stand-in warning, enforcement state); server env table gained `OTP_SECRET`/`JWT_SECRET`/`OTP_TTL_SECONDS`/`OTP_DEV_MODE`; Features + API summary gained the auth entries; Tests updated to **53/53 across 6 suites** with the auth suite described; Known limitations now list server-side enforcement pending, no email delivery, no account recovery, no server-side logout invalidation, per-account-only throttling, no authorization granularity; stack table and project structure updated with the auth files. Next entry should be 14.
- **Key logic explained:** Phase D deliberately separates *review* from *remedy*: every auth claim in the README was worded against the code as read (guard = client-side UX only; `requireAuth` exists but protects nothing), so the docs can't overstate security the tests haven't proven. The findings were graded by exploitability: the public-routes issue (1) and missing throttling (2) are the ones an attacker needs no credentials for, so they head the list and map to approved Phase E steps; the subtler issues (3–6) are real but lower-impact and need the user's go-ahead before any behaviour change, per the phase instruction.
- **Risks / things to double-check:**
  - Findings 3–6 remain open until approved: secret fallbacks, register enumeration, verify race, timing side-channel. Phase E steps as scoped do not include 3–6 — they need explicit approval (or folding into an E step) before touching code.
  - README accuracy is only as fresh as this review; after Phase E changes enforcement, the Authentication/limitations sections must be updated again (planned in E6).
  - Frontend remains without automated tests — manual click-throughs are the only UI verification.
- **How to verify:**
  1. Read the README's Authentication section against `server/src/controllers/auth.controller.js` and `server/src/app.js` — every claim (hash-only storage, TTL/attempts/cooldown, generic messages, devOtp gating, unmounted `requireAuth`) matches the code.
  2. `git diff --stat` for this phase shows only `README.md` and `CODE0_LOG.md` — no code files changed.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 14: Phase E1 — Harden/verify requireAuth

- **Activity type:** Validation & error handling
- **Goal:** Verify the Bearer-token middleware meets the E1 contract before it is mounted on any route: Bearer-only token read, HS256-pinned verification, uniform non-leaky 401s through the central error handler, and a per-request account re-check.
- **What I asked Code0:** Phase E per the approved scope, step E1: read the token only from `Authorization: Bearer <token>`; verify with `jwt.verify` + explicit `algorithms: ['HS256']`; distinct non-leaky 401s (`Authentication required` vs `Invalid or expired token`); re-check the `LoginAccount` still exists and `isVerified`; `req.user = { loginId }`; error-handler JWT branches only if needed. Stop after the step; log entry with TODO fields.
- **What Code0 produced:**
  - Audit of `server/src/middleware/requireAuth.js` against the contract — every requirement already implemented in Phase B and verified line-by-line: Bearer-only read (`startsWith('Bearer ')`, token never read from cookies/query/body); `jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })` so the header `alg` is never trusted; no header/token → 401 `Authentication required`; every other failure (malformed, tampered, expired, wrong-secret, deleted/unverified account) caught locally → identical 401 `Invalid or expired token`; account re-check via `LoginAccount.findOne({loginId}).lean()` per request; `req.user = { loginId }` on success.
  - `server/src/middleware/errorHandler.js` — **no changes needed**: all JWT failures are caught inside the middleware and mapped to `AppError`, which the central handler already renders as the standard `{ success: false, message }` envelope. Adding `JsonWebTokenError`/`TokenExpiredError` branches would be dead code (and would risk leaking *why* verification failed).
  - Header comment in `requireAuth.js` refreshed: the stale Phase B text ("intentionally NOT applied to any route yet") replaced with the E1 contract — router-level mounting, public-route list, and why no JWT branches exist in the error handler. Behavioural code unchanged.
- **Key logic explained:** Pinning `algorithms: ['HS256']` means verification never honours an attacker-supplied `alg` header (the classic RS256→HS256 confusion attack), and collapsing every failure past the no-token case into one message means the API can't be used as an oracle for *why* a token failed. The per-request account re-check is what makes account deletion effective immediately: the JWT itself remains a valid 1h credential cryptographically, but the database lookup is the real revocation switch.
- **Risks / things to double-check:**
  - `JWT_SECRET` still falls back to a hard-coded dev value when unset (Phase D finding 3 — fix awaiting approval; E5/E6 document it, and E5's production posture notes cover deployment).
  - The contract is proven by the E3 test additions (garbage/wrong-secret/expired/deleted-account tokens); until E3 runs, this verification is by code reading only.
- **How to verify:**
  1. Read `server/src/middleware/requireAuth.js` — Bearer-only read, HS256-pinned verify, two uniform 401s, account re-check, `req.user`.
  2. `git diff` for this step touches only the header comment in `requireAuth.js` (plus this log entry) — no behavioural change yet; E2 mounts it.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 15: Phase E2 — Apply requireAuth at router level + /me (redone)

- **Activity type:** Validation & error handling
- **Goal:** Mount the verified `requireAuth` middleware so incident/stats data can't be read or changed without a valid JWT: router-level application (no future route can be forgotten), protected `GET /api/auth/login-log`, public health + three OTP endpoints, and a new protected `GET /api/auth/me` for frontend token validation on load.
- **What I asked Code0:** Phase E step E2 per the approved scope: public = `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`; protected = ALL `/api/incidents` routes, `GET /api/stats`, `GET /api/auth/login-log`; apply once at router level (`router.use(requireAuth)`), show the final route table with a Public/Protected column, add `GET /api/auth/me`. Stop after the step; log entry with TODO fields. (This step was redone at the user's request after a first pass: the E2 changes were reverted to HEAD and re-applied cleanly; comments are marked "E2 redo".)
- **What Code0 produced:**
  - `server/src/routes/incident.routes.js` — `router.use(requireAuth)` immediately after router creation (all 7 incident routes protected, including any added later).
  - `server/src/routes/stats.routes.js` — same router-level guard for `GET /api/stats` (stale mount comment also corrected).
  - `server/src/routes/auth.routes.js` — `requireAuth` on `GET /login-log` and the new `GET /me` route only; the three OTP endpoints stay public (the auth router itself is deliberately not guarded, since login must be reachable logged-out).
  - `server/src/controllers/auth.controller.js` — new `getMe` handler returning `{ success: true, data: { loginId } }` from `req.user` (populated by `requireAuth`, whose account re-check already ran).
  - Final route table (Public/Protected): `GET /api/health` + `GET /health` — Public; `POST /api/auth/register` — Public; `POST /api/auth/request-otp` — Public; `POST /api/auth/verify-otp` — Public; `GET /api/auth/login-log` — Protected; `GET /api/auth/me` — Protected; `GET/POST /api/incidents`, `GET/PATCH/DELETE /api/incidents/:id`, `PATCH /api/incidents/:id/status`, `POST /api/incidents/:id/updates` — Protected; `GET /api/stats` — Protected.
- **Key logic explained:** Router-level `router.use(requireAuth)` was chosen over per-route middleware so protection is the default for anything added to those routers later — a new incident route can't accidentally ship public. The auth router is the deliberate exception: it mixes public entry points (register/request/verify) with protected ones (login-log/me), so the guard is attached per-route there. `/me` returns only the loginId (already proven by the token + account re-check), giving the frontend a cheap, safe way to validate a stored token on load without exposing any account data.
- **Risks / things to double-check:**
  - Existing suites now hit 401s until E3 retrofits the token helper — expected, and the next step; no test was run against E2 alone (it would fail by design, and the count that matters is E3's after-fix run).
  - The web UI (Phase C) already sends the token via the Axios request interceptor, so logged-in browsing keeps working; a logged-out direct API call now gets 401 by design.
- **How to verify:**
  1. Route table above vs `server/src/routes/{incident,stats,auth}.routes.js` — guard placement matches.
  2. After E3: `cd server && npm test` — full suite green with tokens attached; tokenless protected calls return 401.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 16: Phase E3 — Tests: token helper + 401 coverage

- **Activity type:** Validation & error handling
- **Goal:** Make the whole suite pass against the E2-enforced API without weakening any assertion: a test-token helper that creates a verified account, the `Authorization` header added to existing incident/stats requests (setup only), and a new authorization battery proving missing/garbage/wrong-secret/expired/deleted-account tokens are rejected while public routes keep working tokenless.
- **What I asked Code0:** Phase E step E3 per the approved scope: helper creates a verified `LoginAccount` and returns a signed token; every existing incident/stats/filter/transition/update test sends it via the `Authorization` header with expected values unchanged; new tests for each protected family returning 401 with no token, garbage token, wrong-secret token, expired token (signed past `exp`, no sleeping), and valid token whose account was deleted; `/api/health` and the three public auth routes still work tokenless; report real counts before and after.
- **What Code0 produced:**
  - `server/tests/setup.js` — `getAuthToken()`/`authHeader()` helpers: creates a verified `LoginAccount` (unique loginId/email per call), signs an HS256 JWT, caches it per test (accounts are wiped in `afterEach`, so the cache is revalidated against the DB and recreated when missing). Also pins a test `JWT_SECRET` when unset — required because the helper's fallback (`'test-jwt-secret'`) and `requireAuth`'s fallback (`'dev-jwt-secret'`) otherwise disagree in suites that don't set the env (found live: first E3 run was 34 passed / 38 failed, all still-401 in the five retrofitted suites while auth/authz passed).
  - Retrofit (request setup only — no `expect(...)` line changed): `incidents.test.js`, `filtering.test.js`, `stats.test.js` got `.set(await authHeader())` on each protected request; `transitions.test.js` and `updates.test.js` got it inside their suite-local `changeStatus`/`addUpdate` helpers (one line each covers all call sites); `auth.test.js` got it on the `login-log` request only (its register/request/verify tests are public by design).
  - `server/tests/authz.test.js` (new, 19 tests): each protected family (incidents list/create, stats, login-log, `/me`) → 401 `Authentication required` with no token; incident sub-resources (get/edit/status/updates/delete) → 401 tokenless; garbage token, wrong-secret token, and expired token (signed with `expiresIn: '-1s'`) → uniform 401 `Invalid or expired token`; header without `Bearer ` prefix → 401 `Authentication required`; valid token + deleted account → 401 (with a same-test sanity 200 before deletion proving the kill); valid token + unverified account → 401; public routes tokenless (`/health` 200, register 201, request-otp 200, verify-otp wrong-code 401 `Invalid OTP` from the endpoint itself); `GET /api/auth/me` → 200 `{loginId}` with token, 401 without.
- **Key logic explained:** The helper had to be *lazy per test* rather than `beforeAll`-once, because the harness wipes all collections after every test — a token minted in `beforeAll` would point at a deleted account by the second test (which is exactly the deleted-account case the battery now asserts). The secret pin in `setup.js` works because every suite requires `./setup` before `../src/app`, so the env is set before `requireAuth` ever reads its fallback.
- **Risks / things to double-check:**
  - The retrofit was verified by the green run, but double-check the diff if you want absolute certainty no assertion moved: `git diff server/tests` should show only `.set(await authHeader())` insertions, helper imports, and the new file.
  - Authz tests sign expired tokens with a negative `expiresIn` (no sleeping) — `jsonwebtoken` honours past `exp` at verify time, which is what `requireAuth` checks.
- **How to verify:**
  1. `cd server && npm test` → **72 passed, 72 total** (7 suites), exit 0 — verified by Code0 this step. Before E3 (user's run after E2): 39 failed / 14 passed, every failure a 401. After: 72/72 (53 pre-existing assertions intact + 19 new).
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 17: Phase E4 — Frontend 401 handling and token validation

- **Activity type:** Validation & error handling
- **Goal:** Align the client with the E2-enforced API: a 401 on a protected call clears the token, redirects to `/login`, and shows "Session expired, please log in again"; a stored token is validated against `GET /api/auth/me` on app load; wrong-OTP and other non-401 errors keep their existing handling; logout clears the token everywhere.
- **What I asked Code0:** Phase E step E4 per the approved scope: Axios request interceptor already attaches the token; a response interceptor that gets 401 on a protected call clears the token, redirects to `/login`, shows the session-expired message, and must NOT log out on 400/404; on app load call `GET /api/auth/me` to validate a stored token before rendering protected pages; Logout clears the token everywhere stored.
- **What Code0 produced:**
  - `client/src/auth/tokenStore.js` — added a one-shot session-expired flag in `sessionStorage` (`markSessionExpired()` / `consumeSessionExpired()`) so the notice survives the redirect to `/login` and shows exactly once.
  - `client/src/api/axios.js` — response interceptor gained an E4 branch: on `401` whose request URL is NOT under `/auth/`, it calls `clearToken()`, sets the expired flag, and hard-redirects (`window.location.assign('/login')`, skipped if already there), while still rejecting with the normalized error (`status: 401`) so in-flight page code settles gracefully. Auth-endpoint 401s (wrong OTP, locked, expired OTP) never enter this branch — they remain ordinary errors the login page displays. 400/404/network handling is byte-identical to before. (The request interceptor's stale Phase C comment was also refreshed.)
  - `client/src/api/auth.js` — new `getMe()`: calls `GET /auth/me`; on 401 it clears the token + flags the notice and rethrows (since `/me` is an `/auth/` URL the interceptor deliberately does not fire for it); on network/other failures it rethrows *without* clearing — a briefly-down backend must not log the user out. `logout()` verified to clear memory + `sessionStorage` via `clearToken()`.
  - `client/src/App.jsx` — on mount, if a token exists, validates it via `getMe()`; on 401 clears + flags + navigates to `/login` (replace); cancellation-guarded. Nav login state is now React state synced on route changes (via `useLocation`), replacing the render-time `hasToken()` read, and the stale "server enforcement in Phase E" comment updated. Protected routes remain wrapped in `RequireAuth` (now a second layer behind real server enforcement).
  - `client/src/pages/LoginPage.jsx` — on mount consumes the expired flag once and renders "Session expired, please log in again." in the error banner.
- **Key logic explained:** The interceptor scope is the crux: `/auth/verify-otp` *legitimately* returns 401 for a wrong OTP, so "401 ⇒ logout" can only apply to non-auth URLs — anything else would bounce users mid-login and swallow the attempts-remaining message. `/me` needed its own 401 handling for the mirror reason: it lives under `/auth/`, so the interceptor ignores it, and `getMe()` performs the same clear+flag itself, with `App.jsx` doing the navigation. Transient failures (network error, 500) deliberately do *not* clear the token — only a definitive 401 from the server ends a session.
- **Risks / things to double-check:**
  - The hard redirect (`window.location.assign`) on a protected-call 401 reloads the SPA; in-flight page state is discarded, which is intended for an ended session but worth knowing.
  - If several protected requests fail at once (e.g. dashboard firing stats+list), the first 401 clears+redirects; the rest settle as rejected promises against an unmounted tree — harmless, but the console may show cancelled-request noise.
  - Browser-level verification (expire a token, watch the redirect + notice; stop the backend, confirm no logout) remains a manual click-through — `npm run build` passing is the automated evidence for this step.
- **How to verify:**
  1. `cd client && npm run build` → clean build (verified by Code0 this step: 110 modules, JS 251.90 kB / gzip 82.55 kB, exit 0).
  2. With the server running: log in, then delete the account server-side (or wait out/corrupt the token) and reload → redirected to `/login` with "Session expired, please log in again."; wrong OTP on the login page still shows the server's attempts message with no redirect; stopping the backend and reloading shows the backend-down banner, NOT a logout.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 18: Phase E5 — API hardening (helmet, rate limits, CORS, body cap)

- **Activity type:** Validation & error handling
- **Goal:** Add basic API hardening with only `helmet` and `express-rate-limit` as new dependencies: security headers, a 10kb body cap, strict rate limiting on the OTP endpoints with a looser limit elsewhere (bypassed under tests so suites don't flake), and CORS pinned to `CLIENT_URL` with no wildcard fallback — stating the trade-off of each.
- **What I asked Code0:** Phase E step E5 per the approved scope: helmet headers; strict limit (e.g. 5 req / 15 min / IP) on `/api/auth/request-otp` and `/api/auth/verify-otp`, looser on the rest; disable/raise under `NODE_ENV=test`; CORS restricted to `CLIENT_URL` only; `express.json({ limit: '10kb' })`; helmet + express-rate-limit the only new dependencies; run `npm test` and report.
- **What Code0 produced:**
  - `server/package.json` — added exactly two dependencies: `helmet`, `express-rate-limit`.
  - `server/src/app.js` — `helmet()` mounted first. `express.json({ limit: '10kb' })` + urlencoded 10kb cap. CORS: `origin: process.env.CLIENT_URL || false` — no wildcard; when unset, cross-origin browser calls fail closed (non-browser clients unaffected). Limiters: strict (5 / 15 min / IP) mounted on `/api/auth/request-otp` and `/api/auth/verify-otp`; loose (100 / min / IP) on `/api/incidents`, `/api/stats`, and the rest of `/api/auth` — all emitting the standard `{success:false, message}` envelope with `RateLimit-*` headers and skipped under Jest (`JEST_WORKER_ID` present, evaluated per request).
  - First E5 suite run failed live with 8 × 429 in `auth.test.js`: the bypass had keyed on `NODE_ENV === 'test'` captured at load, but the auth suites flip `NODE_ENV` to `'development'` to enable `devOtp` — so limiters stayed active and throttled the suite itself. Fixed by keying the skip on `JEST_WORKER_ID` (set by Jest, never in deployment) evaluated per request. Final run: **72 passed / 72 total, 7 suites, exit 0**.
- **Trade-offs (one per item, as requested):**
  - *helmet:* its defaults can theoretically break exotic clients expecting missing headers, but for a JSON API they are inert and additive — the safest item in this step.
  - *10kb body cap:* every legitimate payload here is a few hundred bytes, so the cap costs nothing today; a future bulk-upload feature must raise it deliberately. Oversized bodies now die in the parser before any route code runs.
  - *Rate limits:* the strict OTP limiter bounds credential guessing per IP (complementing the per-code 3-attempt cap) at the cost of also throttling a legitimate user behind a shared NAT after 5 tries/15 min — acceptable for OTP login, and the error message tells them to wait. Skipping under Jest means limiter behaviour is **not** covered by the suite (verified by the live 429s during development, ironically); behind a proxy, `trust proxy` would additionally be needed for correct per-IP keying — not set, direct deployment assumed.
  - *CORS fail-closed:* forgetting `CLIENT_URL` previously failed *open* (`*`); now it fails *closed* — a misconfigured deploy shows browser CORS errors instead of silently exposing the API to any origin. Local dev is unaffected (`.env` sets `CLIENT_URL=http://localhost:5173`).
- **Key logic explained:** The limiters are mounted *before* the routers (and the strict ones on the exact OTP paths ahead of the auth router), so throttling happens before controllers, hashing, or DB work — cheap rejection first. The `JEST_WORKER_ID` skip exists because the alternative (`NODE_ENV` captured at load) was defeated by the suites' own env manipulation; per-request evaluation against a variable the tests never touch removes that whole failure class while leaving real deployments always-limited.
- **Risks / things to double-check:**
  - Manual spot-check recommended: with the dev server running, hammer `POST /api/auth/request-otp` 6 times and confirm the 6th is 429 with `RateLimit-Limit: 5` headers; confirm responses carry helmet headers (`X-Content-Type-Options: nosniff` etc.).
  - If this API is ever deployed behind a reverse proxy/load balancer, set `app.set('trust proxy', 1)` or all clients share one rate-limit bucket (the proxy's IP).
  - In-memory rate-limit stores reset on restart and don't coordinate across instances — fine at this scale, listed honestly.
- **How to verify:**
  1. `cd server && npm test` → **72 passed, 72 total** (7 suites), exit 0 — verified by Code0 this step (after fixing the test-bypass keying described above).
  2. Manual limiter/header checks as in Risks.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO


### Entry 19: Phase E6 — Docs: route table and limitations

- **Activity type:** Validation & error handling
- **Goal:** Update the README to the enforced reality after E1–E5: Public/Protected route table, `Authorization: Bearer` format, `/me`, hardening notes, and limitations rewritten to what the tests actually prove — without claiming security beyond the evidence.
- **What I asked Code0:** Phase E step E6 per the approved scope: README protected-vs-public route table, auth header format, known limitations updated; do not claim anything is secure beyond what the tests prove. Final E6 log entry, TODO fields untouched.
- **What Code0 produced:**
  - `README.md` intro + Features: "not yet enforced" replaced with server-enforced summary (Bearer required on incident/stats/login-log; UI guard now a second layer; `/me` validation + session-expiry redirect on the client).
  - Authentication section: enforcement-state paragraph replaced with the contract as implemented and tested (router-level mounting, Bearer-only, HS256 pinned, per-request account re-check, two uniform 401s) plus the header format block and a **Public vs Protected route table** (health + 3 OTP endpoints public; login-log, `/me`, all incidents, stats protected). `login-log`/`me` rows in the endpoint table marked Protected.
  - New hardening paragraph (E5): helmet headers, 10kb body cap, strict 5/15min/IP limiter on the OTP endpoints + 100/min/IP elsewhere (skipped under Jest by design, `RateLimit-*` headers, standard envelope), CORS pinned to `CLIENT_URL` with no wildcard fallback.
  - API summary: 401/429 behaviour documented in the envelope paragraph; auth row now includes `/me`.
  - Tests section: **72/72 across 7 suites** — original 53 assertions unchanged (suites now send a test JWT) + new `authz.test.js` described (401 families, garbage/wrong-secret/expired, deleted-account kill, public routes tokenless, `/me`).
  - Known limitations rewritten: removed the now-false "routes not yet protected", "per-account throttling only", and "CORS falls back to *" entries; added authn≠authz (no roles/ownership), dev secret fallbacks must be set for real deployments, no per-token revocation (1h JWT; account deletion is the kill switch), in-memory/single-instance rate limiting (manual verification, `trust proxy` caveat), deliberate 10kb cap. Still-true items (no email delivery, no account recovery, state-only filters, transition-map mirror, seed wipes, no frontend tests) kept.
  - Key design decisions: added the enforcement entry (router-level default-protect, HS256 pin, uniform 401 oracle-avoidance, regression-proof via setup-only test retrofit).
  - Claim check: searched the README for stale phrasing ("not yet enforced", "pending", "53/53", "CORS falls back", "callable without a token") — zero matches; every edited claim was worded against the E1–E5 code and the 72-test run.
- **Key logic explained:** E6's discipline is that the docs claim exactly what E3's tests prove and no more: enforcement is real because 19 tests assert the 401s (including the deleted-account kill with a same-test 200 beforehand); rate limiting is documented as *manually* verified because the suite skips it under Jest by design; and the remaining weaknesses (dev secret fallbacks, no revocation list, no authorization granularity) are stated as limitations rather than smoothed over. The route table doubles as the checklist a future contributor uses to spot an accidentally-public route.
- **Risks / things to double-check:**
  - Phase D findings 3–6 (hard-coded secret fallbacks, register enumeration, verify race, `request-otp` timing side-channel) remain open and documented — they were not folded into Phase E and still await explicit approval.
  - Frontend behaviour (E4 redirect/notice flows) is build-verified only; the browser click-throughs listed in Entry 17 remain manual.
- **How to verify:**
  1. Read the README Authentication + Known limitations sections against `server/src/app.js`, the route files, and `tests/authz.test.js` — table, header format, and limits match the code; no stale "pending enforcement" text remains.
  2. `cd server && npm test` → **72 passed, 72 total** (7 suites) — the count the README now cites.
- **Verified by me:** TODO
- **My changes / corrections:** TODO
- **Final outcome:** TODO
- **Commit:** TODO
