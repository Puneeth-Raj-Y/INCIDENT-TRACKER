# Incident Tracker

A full-stack (MERN) incident-tracking app: record incidents against services, work them through a strict status lifecycle (open → investigating → resolved, with reopen), keep a timeline of updates on each incident, and see at a glance how many incidents you have, how severe they are, and how long they typically take to resolve.

The codebase is split into two independently runnable packages:

- **`server/`** — Express + Mongoose API (CommonJS), with Zod request validation, a central error handler, a `$facet` stats aggregation, and a Jest + Supertest + in-memory-MongoDB test suite.
- **`client/`** — Vite + React SPA (ESM) with React Router, a single Axios layer with an error-normalizing interceptor, reusable badges/loader/error components, and four pages: Dashboard, Incidents list, Create incident, Incident detail.

No authentication: this is an assessment-scope tool. Anyone who can reach the API can read and modify incidents.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, Axios 1 (plain CSS, no UI library) |
| Backend | Node/Express 4, Mongoose 8, Zod 3 |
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

Unknown routes return 404 `{ success: false, message: "Route not found: <METHOD> <path>" }`. Validation failures return 400 `"Validation failed"` with the `errors` list. Invalid transitions return 400 with a message naming the valid next statuses.

## Tests

Backend suite (Jest + Supertest against an in-memory MongoDB — never touches your Atlas/local database):

```bash
cd server && npm test
```

**Latest result: 39/39 passing** (5 suites):

- `tests/incidents.test.js` — create valid/invalid (missing/short title, bad severity, resolved-without-note), get-by-id, malformed id 404, unknown id 404, edit, delete, empty-list pagination, and the Mongoose-`ValidationError` handler mapping (400 with `{field, message}` errors) driven through the model directly
- `tests/transitions.test.js` — every valid transition (incl. reopen clearing `resolvedAt`/note), invalid transitions → 400, resolve without/blank note → 400
- `tests/updates.test.js` — append, empty/missing/over-long message → 400, valid/invalid `statusChange`
- `tests/filtering.test.js` — status/severity/service filters, combined filters, newest-first, pagination
- `tests/stats.test.js` — known data → counts + `37.5` average; zero-resolved → `null`; empty DB → zeroed counts

The first run downloads a `mongod` binary for `mongodb-memory-server` (needs network; can take a minute). There is no frontend test runner in this project — the client is verified by `npm run build` plus manual browser checks.

## Known limitations

- **No authentication or authorization.** Anyone reaching the API can read/write/delete. Fine for the assessment scope; not for production.
- **CORS falls back to `*` when `CLIENT_URL` is unset.** Set `CLIENT_URL` in `server/.env` for anything beyond throwaway local use.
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
- **Plain CSS, no component library** — spec-driven; styling is one `index.css` with reusable classes (badges, cards, tables, timeline).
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
    validators/           Zod schemas (create/edit/status/add-update)
    middleware/           validate(), errorHandler, notFoundHandler
    controllers/          incident, stats, health
    routes/               incident, stats, health
    utils/                AppError, asyncHandler, allowedTransitions
  tests/                  Jest suites (in-memory MongoDB)
client/
  index.html, vite.config.js
  src/
    main.jsx, App.jsx     router root + shell/routes
    api/                  axios instance + interceptor, incident API functions
    components/           SeverityBadge, StatusBadge, Loader, ErrorMessage
    pages/                Dashboard, Incidents (list), CreateIncident, IncidentDetail
    utils/constants.js    severities/statuses + transition mirror for the UI
```

## Development log

`CODE0_LOG.md` records every phase: goal, what was produced, key logic, risks, how it was verified, and the commits — including the bugs the test suite caught along the way.
