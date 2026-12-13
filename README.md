# Incident Tracker

A full-stack (MERN) incident-tracking app: record incidents against services, work them through a strict status lifecycle (open → investigating → resolved, with reopen), keep a timeline of updates on each incident, and see at a glance how many incidents you have, how severe they are, and how long they typically take to resolve.

The codebase is split into two independently runnable packages:

- **`server/`** — Express + Mongoose API (CommonJS), with Zod request validation, a central error handler, a `$facet` stats aggregation, and a Jest + Supertest + in-memory-MongoDB test suite.
- **`client/`** — Vite + React SPA (ESM) with React Router, a single Axios layer with an error-normalizing interceptor, reusable badges/loader/error components, and pages for Dashboard, Incidents list, Create incident, Incident detail, Login, Register, and Access log.

**Authentication is OTP-based** (login ID + 6-digit one-time code → JWT), stored in separate `LoginAccount`/`OtpRequest` collections, and **enforced server-side**: incident, stats, and login-log routes require `Authorization: Bearer <token>` (see [Authentication](#authentication) for the Public/Protected route table). The web UI guards its pages, attaches the token automatically, validates it on load, and bounces to `/login` when the server rejects it. There is still no email/SMS provider: in development mode the code is shown on screen instead (see the dev-mode note below).

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, Axios 1 (plain CSS, no UI library) |
| Backend | Node/Express 4, Mongoose 8, Zod 3, jsonwebtoken 9 (OTP auth) |
| Database | MongoDB (Atlas or local `mongod`); tests use `mongodb-memory-server` |
| Tests | Jest 29 + Supertest 7 (backend only) |

## Prerequisites

- Node.js 18+ and npm
- A reachable MongoDB:
  - **Atlas:** a free cluster, a database user, and your IP allowlisted under *Network Access*, or
  - **Local:** MongoDB Community Server running on `mongodb://localhost:27017`

## Setup

```bash
# 1. Install dependencies (separate packages)
cd server && npm install
cd ../client && npm install

# 2. Configure environment (see below)
cp server/.env.example server/.env    # then edit server/.env (MONGO_URI, PORT, CLIENT_URL)
cp client/.env.example client/.env    # then edit client/.env (VITE_API_URL)

# 3. (Optional) Seed 4 deterministic incidents for /api/stats checks
cd server && node seed.js

# 4. Run the API (terminal 1) — http://localhost:5000 by default
npm run dev          # nodemon; or: npm start

# 5. Run the web app (terminal 2) — http://localhost:5173
cd ../client && npm run dev
```

Open http://localhost:5173 in the browser. Useful checks:

- `GET http://localhost:5000/api/health` → `{ success: true, data: { status: "ok", db: "connected", ... } }`
- After seeding, `GET http://localhost:5000/api/stats` → `byStatus {open:1, investigating:1, resolved:2}`, `bySeverity {P1:2, P2:2, P3:0, P4:0}`, `avgTimeToResolveMinutes: 37.5`
- Stop the API server and reload the web page → every page shows a "Cannot reach the server — is the backend running?" banner instead of breaking.

### Client production build

```bash
cd client && npm run build   # outputs client/dist/
```

## Environment variables

Server (`server/.env`):

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `MONGO_URI` | Yes — the server exits immediately if missing | — | MongoDB connection string (Atlas `mongodb+srv://…` or local) |
| `PORT` | No | `5000` | Port the API listens on. If 5000 is busy, set `PORT=5001` and update `VITE_API_URL` to match |
| `CLIENT_URL` | No | `*` (any origin) when unset | Origin allowed by CORS. Set to `http://localhost:5173` for local dev |
| `NODE_ENV` | No | `development` | `production` omits the `errors` array from error responses and never leaks stack traces |
| `OTP_SECRET` | Yes for real auth use | — (dev fallback exists) | HMAC-SHA256 secret used to hash OTP codes before storage. Set a long random value |
| `JWT_SECRET` | Yes for real auth use | — (dev fallback exists) | Secret used to sign/verify session JWTs (HS256, 1h expiry). Set a long random value |
| `OTP_TTL_SECONDS` | No | `120` | OTP lifetime in seconds (the server checks expiry in code; the TTL index only cleans up). Keep at 120 unless you have a reason to change it |
| `OTP_DEV_MODE` | No | `false` | **Development only.** When `true` *and* `NODE_ENV=development`, the OTP is printed to the server console and returned as `devOtp` — a stand-in for email/SMS. Never enable outside local development |

Client (`client/.env`):

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL of the API, including the `/api` prefix. Set this when the server runs on a non-default port |

> Never commit a real `.env`. Both `.env` files are git-ignored; the checked-in `.env.example` files contain placeholders only.

## Features

- **Incident lifecycle with enforced transitions:** `open → investigating`, `open → resolved`, `investigating → resolved`, `resolved → investigating` (reopen). Everything else (e.g. `investigating → open`, `resolved → open`, no-ops) is rejected with 400. Resolving requires a resolution note; reopening clears `resolvedAt` and the note.
- **Timeline per incident:** every status change auto-appends an entry; manual updates (optionally carrying a valid status change) append too.
- **Filtering + pagination:** list by `status`, `severity`, `service`; newest first; `page`/`limit` with `total`/`totalPages` in the response.
- **Reliability stats:** one `$facet` aggregation returns counts by status, counts by severity, and average time-to-resolve in minutes (resolved incidents only, `null` when none).
- **Dashboard:** stat cards for the above plus the currently open incidents.
- **Two-layer validation:** Zod at the HTTP boundary (friendly per-field 400s) and Mongoose at the schema level (storage integrity), normalized to one error shape by the central error handler; the frontend mirrors the Zod rules for instant feedback and shows server errors when they still occur.
- **Backend-down handling:** the Axios interceptor detects network failures and every page shows a clear "is the backend running?" message.
- **DB-aware health check:** `GET /api/health` reports real connection state (200 when connected, 503 when not).
- **OTP login (server-enforced):** register a login ID + email, receive a 6-digit one-time code (2-minute validity, 3 attempts max, 30s resend cooldown, single-use), exchange it for a 1-hour JWT. Incident/stats/login-log routes reject unauthenticated calls with 401 (proven by tests); the UI attaches the token, validates it on load via `/api/auth/me`, and handles session expiry with a redirect to `/login` (see [Authentication](#authentication)).

## Authentication

Login is passwordless and OTP-based. Codes are generated server-side (`crypto.randomInt`, 6 digits), stored **only as HMAC-SHA256 hashes** (`HMAC(otp, OTP_SECRET)`) in the separate `OtpRequest` collection, compared with `crypto.timingSafeEqual`, valid for **2 minutes** (`OTP_TTL_SECONDS=120`), single-use, with a **maximum of 3 wrong attempts** and a **30s resend cooldown** (a new code invalidates the previous one). A failed attempt, an expired/locked code, and an unknown login ID all produce the same generic messages, so accounts cannot be enumerated. Accounts live in their own `LoginAccount` collection — incident data is untouched by auth.

```
REGISTER                 REQUEST OTP                  VERIFY OTP
POST /api/auth/          POST /api/auth/              POST /api/auth/
  register                 request-otp                  verify-otp
    │                        │                            │
    │  { loginId, email }   │  { loginId }               │  { loginId, otp }
    ▼                        ▼                            ▼
 LoginAccount created     OtpRequest created           hash match? ── no ──► 401 "Invalid OTP"
 (isVerified=false)       (hash only, expiresAt,       │              attempts++ (max 3, then locked)
                          attempts=0, consumed=false)  │ yes
                                                       ▼
                          delivery: dev-mode only      consumed=true, isVerified=true,
                          print + devOtp returned      lastLoginAt=now
                          (email/SMS stand-in)         │
                                                       ▼
                                                JWT (HS256, 1h) ──► client stores token
                                                       │
  subsequent API calls:  Authorization: Bearer <token>  (Axios request interceptor)
```

| Method & path | Description |
|---|---|
| `POST /api/auth/register` | Body `{ loginId (3–40, lowercase alnum), email }` → 201 account (`isVerified: false`). Registration alone does not log you in |
| `POST /api/auth/request-otp` | Body `{ loginId }` → 200. Unknown login IDs get the identical generic response (`If the account exists, an OTP was sent`) with no `devOtp`, so probing cannot enumerate accounts. Known accounts: previous codes invalidated, new code stored hashed; a second request within 30s → 429 |
| `POST /api/auth/verify-otp` | Body `{ loginId, otp }` → on success `{ token, loginId, isVerified: true, lastLoginAt }` (JWT, HS256, 1h). Wrong code → 401 with attempts remaining; 3 wrong → locked; expired → 401 `OTP expired`; consumed codes cannot be reused |
| `GET /api/auth/login-log` | 🔒 **Protected.** Lists `{ loginId, isVerified, lastLoginAt, createdAt }` for every account — **never** OTPs or hashes |
| `GET /api/auth/me` | 🔒 **Protected.** Returns `{ loginId }` for the authenticated caller — the frontend uses it to validate a stored token on page load |

**Delivery stand-in (dev mode):** no email/SMS provider is configured. When `NODE_ENV=development` **and** `OTP_DEV_MODE=true`, the plain OTP is printed to the server console (`[DEV OTP] loginId=… otp=…`) and included as `devOtp` in the `request-otp` response, where the login page displays it in a clearly labelled hint. In every other configuration the OTP is **never** exposed. This is a development stand-in for real email/SMS delivery — do not enable it outside local development.

**Token storage (browser):** the SPA keeps the JWT in memory, mirrored to `sessionStorage`. Trade-off: memory-only loses the session on reload; `localStorage` survives forever but any injected script (XSS) can steal the token permanently; `sessionStorage` survives reloads within the tab and dies with the tab, bounding XSS exposure to the tab's lifetime. It is still JS-readable — this app has no httpOnly-cookie session.

**Enforcement state (server-side, since E2):** `requireAuth` is mounted at router level on the incident and stats routers — so future routes added there are protected by default — and per-route on `login-log`/`me`. The token is read **only** from the `Authorization: Bearer <token>` header, verified with HS256 pinned (`algorithms: ['HS256']`, the header's `alg` is never trusted), and the account is **re-checked on every request** (must still exist and be verified, so deleting/unverifying an account kills its tokens immediately). Failures are uniform and non-leaky: no token → 401 `Authentication required`; anything else wrong (malformed, tampered, expired, wrong secret, deleted/unverified account) → 401 `Invalid or expired token`. The browser guard is now a second, UX layer in front of real enforcement — and the client validates the stored token on load via `/me` and redirects to `/login` (with a "Session expired" notice) on any protected-call 401, while wrong-OTP 401s from the auth endpoints themselves never trigger logout.

Send the token on every protected call:

```
Authorization: Bearer <jwt-from-verify-otp>
```

**Public vs protected routes:**

| Route | Access |
|---|---|
| `GET /api/health` (and `/health`) | Public |
| `POST /api/auth/register` | Public |
| `POST /api/auth/request-otp` | Public (strictly rate-limited, see below) |
| `POST /api/auth/verify-otp` | Public (strictly rate-limited, see below) |
| `GET /api/auth/login-log` | 🔒 Protected |
| `GET /api/auth/me` | 🔒 Protected |
| `GET/POST /api/incidents`, `GET/PATCH/DELETE /api/incidents/:id`, `PATCH /api/incidents/:id/status`, `POST /api/incidents/:id/updates` | 🔒 Protected |
| `GET /api/stats` | 🔒 Protected |

**API hardening (E5):** `helmet()` security headers on every response; request bodies capped at **10kb** (oversized payloads are rejected by the parser before any route runs); rate limiting — **5 requests / 15 min / IP** on `request-otp` + `verify-otp` (bounds guessing beyond the per-code 3-attempt cap), **100/min/IP** on the rest of `/api`, both skipped under Jest so the suites don't flake, standard `{success:false, message}` envelope with `RateLimit-*` headers; CORS pinned to `CLIENT_URL` with **no wildcard fallback** — if `CLIENT_URL` is unset, cross-origin browser calls fail closed rather than silently allowing any origin.

## API summary

All responses use the envelope `{ success, data }` on success and `{ success: false, message, errors? }` on failure, where `errors` (validation failures only, omitted in production) is `[{ field: "<dot.path>", message: "<reason>" }]`.

| Method & path | Description |
|---|---|
| `GET /api/health` (also `/health`) | Server + database status; 200 `ok`/`connected` or 503 `degraded` |
| `POST /api/incidents` | Create. Body: `title` (required, 5–120 chars), `description` (optional, ≤2000), `service` (required), `severity` (`P1`–`P4`, required), optional `status` (default `open`) and `resolutionNote` (required when `status` is `resolved`). → 201 with the incident |
| `GET /api/incidents?status=&severity=&service=&page=&limit=` | Paginated list, newest first. → `{ incidents, pagination: { page, limit, total, totalPages } }` |
| `GET /api/incidents/:id` | One incident. Malformed or unknown id → 404 |
| `PATCH /api/incidents/:id` | Edit `title` / `description` / `service` / `severity` (at least one field; other keys ignored) |
| `PATCH /api/incidents/:id/status` | Body `{ status, resolutionNote? }`. Only the valid transitions above; resolving requires a non-empty `resolutionNote`. Sets/clears `resolvedAt`, auto-appends a timeline entry |
| `POST /api/incidents/:id/updates` | Body `{ message (1–1000 chars), statusChange?, resolutionNote? }`. Appends a timeline entry; a `statusChange` must be a valid transition (and resolving via update requires `resolutionNote`) |
| `DELETE /api/incidents/:id` | Deletes the incident → `{ id, deleted: true }` |
| `GET /api/stats` | `{ byStatus: {open, investigating, resolved}, bySeverity: {P1, P2, P3, P4}, avgTimeToResolveMinutes }` (average `null` when nothing is resolved) |
| `POST /api/auth/register` / `request-otp` / `verify-otp`, `GET /api/auth/login-log`, `GET /api/auth/me` | OTP auth endpoints — see [Authentication](#authentication) for the Public/Protected table |

Unknown routes return 404 `{ success: false, message: "Route not found: <METHOD> <path>" }`. Validation failures return 400 `"Validation failed"` with the `errors` list. Invalid transitions return 400 with a message naming the valid next statuses. **Protected routes return 401** — `Authentication required` when no Bearer token is sent, `Invalid or expired token` for every other failure (malformed/tampered/expired/wrong-secret/deleted account) — via the same `{ success: false, message }` envelope. Rate-limited routes return 429 in the same envelope.

## Tests

Backend suite (Jest + Supertest against an in-memory MongoDB — never touches your Atlas/local database):

```bash
cd server && npm test
```

**Latest result: 72/72 passing** (7 suites — the original 53 tests with every assertion unchanged, plus 19 authorization-enforcement tests; incident/stats suites now send a test JWT via the `Authorization` header):

- `tests/incidents.test.js` — create valid/invalid (missing/short title, bad severity, resolved-without-note), get-by-id, malformed id 404, unknown id 404, edit, delete, empty-list pagination, and the Mongoose-`ValidationError` handler mapping (400 with `{field, message}` errors) driven through the model directly
- `tests/transitions.test.js` — every valid transition (incl. reopen clearing `resolvedAt`/note), invalid transitions → 400, resolve without/blank note → 400
- `tests/updates.test.js` — append, empty/missing/over-long message → 400, valid/invalid `statusChange`
- `tests/filtering.test.js` — status/severity/service filters, combined filters, newest-first, pagination
- `tests/stats.test.js` — known data → counts + `37.5` average; zero-resolved → `null`; empty DB → zeroed counts
- `tests/auth.test.js` — register normalization/400s; OTP issued as a 6-digit code with only its HMAC stored; identical generic response for unknown login IDs; 30s resend cooldown → 429; new OTP invalidates the previous one; successful verify → HS256-verifiable JWT + verified account; wrong OTP → 401; lockout after 3 wrong attempts (correct code still refused); expired OTP rejected via backdated `expiresAt` (no sleeping); consumed-OTP reuse rejected; `login-log` payload scanned to prove no `otpHash`/`devOtp`/plain OTP ever leaks
- `tests/authz.test.js` — every protected family (incidents incl. sub-resources, stats, login-log, `/me`) → 401 `Authentication required` with no token; garbage / wrong-secret / expired (signed at `-1s`, no sleeping) tokens → uniform 401 `Invalid or expired token`; non-Bearer header → 401; **valid token + deleted account → 401** (with a same-test 200 before deletion); unverified account → 401; public routes (`/health`, register, request-otp, verify-otp wrong-code) still work tokenless; `GET /api/auth/me` → 200 `{loginId}` with token

The first run downloads a `mongod` binary for `mongodb-memory-server` (needs network; can take a minute). There is no frontend test runner in this project — the client is verified by `npm run build` plus manual browser checks.

## Known limitations

- **Authentication is not authorization.** Any logged-in user can do everything (see below); the token proves *who*, not *what they're allowed to touch*. There are no roles, permissions, or per-user data ownership — incidents are shared across all accounts.
- **Secrets must be set in any real deployment.** `OTP_SECRET`/`JWT_SECRET` fall back to hard-coded dev values when unset (convenient locally, a live hole if deployed as-is). Set long random values — and note `CLIENT_URL` must also be set, or browser calls fail closed (no wildcard fallback since E5).
- **No real email/SMS delivery.** Codes reach the user only via the dev-mode stand-in (`OTP_DEV_MODE=true`: server console + `devOtp` in the response). Without an email provider, OTP login cannot work for real users.
- **No account recovery.** There is no password (OTP is the credential), no recovery flow, and no way to change an account's email. Losing access to the registered login ID means registering a new one.
- **No server-side logout invalidation.** Logging out only discards the token client-side; a copied JWT stays valid until its 1h expiry. Deleting/unverifying the account *does* kill it early (per-request re-check), but there's no per-token revocation list.
- **Rate limiting is in-memory and single-instance.** The per-IP limiters (strict on the OTP endpoints) reset on restart, don't coordinate across replicas, and are skipped under Jest by design — so limiter behaviour is manually verified, not suite-proven. Behind a proxy, `trust proxy` must also be set or all clients share one bucket.
- **10kb body cap is deliberate.** Legitimate payloads are a few hundred bytes; anything larger is rejected by the parser. A future bulk-import/upload feature must raise the limit consciously.
- **List filters live in React state, not the URL** — refreshing or sharing the page loses the current filters/page.
- **The frontend keeps its own copy of the transition rules** (`client/src/utils/constants.js`) mirroring the server's map; if they drift, the server's 400 message is shown, but the buttons could mispredict. Keep the two in sync.
- **`avgTimeToResolveMinutes` is rounded to 2 decimals** and derived from stored timestamps; incidents created with a past `resolvedAt` via seed/test data skew it (by design, for hand-checkable fixtures).
- **No frontend automated tests** (see above); no pagination page-size control in the UI (API defaults to 20 per page, max 100 via query).
- The seed script (`server/seed.js`) wipes the `incidents` collection before inserting its 4 fixture documents — never run it against data you care about.

## Key design decisions

- **`app.js` / `server.js` split** — `app.js` builds and exports the Express app (routes, middleware, error handlers) without listening; `server.js` connects the DB and listens. Tests can therefore drive the app with Supertest without opening a port.
- **Two validation layers** — Zod validates at the request boundary (shape, lengths, cross-field rules like "note required when resolving") and produces friendly 400s before controllers run; Mongoose validates at the schema level so storage invariants hold no matter the entry point. The central `errorHandler` normalizes both (plus `AppError`, cast, duplicate-key, malformed-JSON) into one response shape. (This split is also why a missing `ZodError` branch once turned every validation failure into a 500 — caught by the Phase 5 tests and fixed.)
- **Transition map over if-chains** — allowed next statuses live in one lookup (`ALLOWED_TRANSITIONS`); controllers, error messages, and the frontend mirror all read the same idea.
- **Embedded `updates` subdocuments** — a single-document timeline keeps reads/writes atomic for this scope; entries are append-only and status changes auto-append.
- **One `$facet` aggregation for stats** — counts and the average are computed in a single database round-trip; zero-count buckets are zero-filled in JS so the shape is stable.
- **Shared DB connection for scripts** — `seed.js` connects through `src/config/db.js` (never `mongoose.connect` directly) so the SRV-DNS workaround (`dns.setServers` to public resolvers) lives in exactly one place. This fixed `querySrv ECONNREFUSED` seed failures on machines whose configured DNS is unreachable from Node.
- **Axios interceptor normalization** — one place converts Axios' varied failures into `{ message, errors?, isNetworkError }`, including a distinct backend-down state; pages never inspect raw Axios errors.
- **Plain CSS, no component library** — spec-driven; styling is one `index.css` with reusable classes (badges, cards, tables, timeline), themed with CSS variables (ocean-blue palette; severity/status badge colours kept distinct and accessible).
- **OTP auth in separate collections** — `LoginAccount` and `OtpRequest` are fully separate from `Incident`; codes are stored only as HMAC-SHA256 hashes and compared in constant time, expiry is enforced in code (the MongoDB TTL index is cleanup only), and unknown accounts get response-identical treatment to prevent enumeration.
- **Enforcement at router level, proven by regression tests** — `requireAuth` is mounted once per protected router (`router.use`) so future routes can't ship public by accident; HS256 is pinned in `verify` (never trust the token's `alg` header) and every failure past "no token" collapses to one identical 401 so the API can't be used as a failure oracle. Landing enforcement retrofitted the existing suites with a test-token helper — request setup only, every assertion unchanged — which is how the move from 39 immediate 401s back to a fully green suite was proven.
- **Conventional commits per task** — the history reads phase-by-phase; `CODE0_LOG.md` is the narrative log behind it.

## Project structure

```
server/
  server.js               entrypoint: connect DB, listen
  seed.js                 deterministic 4-incident fixture for /api/stats
  src/
    app.js                app factory (no listen) — CORS, routes, 404 + error handlers
    config/db.js          shared connectDB() (incl. DNS workaround)
    models/Incident.js    schema + embedded updates + indexes
    models/LoginAccount.js, models/OtpRequest.js   (auth collections)
    validators/           Zod schemas (create/edit/status/add-update, auth)
    middleware/           validate(), validateAuth(), requireAuth, errorHandler, notFoundHandler
    controllers/          incident, stats, health, auth
    routes/               incident, stats, health, auth
    utils/                AppError, asyncHandler, allowedTransitions
  tests/                  Jest suites (in-memory MongoDB)
client/
  index.html, vite.config.js
  src/
    main.jsx, App.jsx     router root + shell/routes
    api/                  axios instance + interceptors, incident + auth API functions
    auth/                 tokenStore (memory + sessionStorage), RequireAuth guard
    components/           SeverityBadge, StatusBadge, Loader, ErrorMessage
    pages/                Dashboard, Incidents (list), CreateIncident, IncidentDetail, Login, Register, AccessLog
    utils/constants.js    severities/statuses + transition mirror for the UI
```

## Development log

`CODE0_LOG.md` records every phase: goal, what was produced, key logic, risks, how it was verified, and the commits — including the bugs the test suite caught along the way.
