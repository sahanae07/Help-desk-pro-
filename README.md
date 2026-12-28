# HelpDesk Pro

A full-stack complaint and support ticket management system built with **React (Vite) + Tailwind CSS**, **Node.js + Express**, **SQLite + Prisma**, and **JWT authentication with Role-Based Access Control (RBAC)**.

## Key Features

- **Unique Reference Numbers** — Every ticket gets a sequential ID such as `HD-2026-0001`.
- **Strict Status Workflow** — `Open → Assigned → In Progress → Resolved`, `In Progress ↔ Waiting for Requester`, and **Reopen** (`Resolved → Open`, requester only). All other transitions are rejected by the API.
- **Mandatory Resolution Note** — Tickets cannot move to `Resolved` without a resolution note.
- **SLA & Overdue Tracking** — Unresolved tickets turn overdue after **Urgent: 4h**, **High: 24h**, **Medium: 48h**, **Low: 72h**.
- **Safe File Attachments** — Optional JPG, PNG, or PDF up to **5 MB** with MIME, extension, and magic-byte validation, served only through authenticated ownership checks.
- **Conversation Thread & Full History** — Comments, status updates, resolution notes, system events, assignment log, status timeline, and timestamped audit trail.
- **Search & Filters** — Search by ticket number, subject, or description; filter by category, priority, status, assigned agent, and overdue SLA.
- **Team Lead Dashboard** — Live pending count, overdue alerts, unassigned queue, SLA health rate, stacked workload per agent, category breakdown, and recent audit activity.
- **Admin Panel** — Manage users, roles, account status, password resets, categories, and view the global audit log.

## Roles

| Role | Permissions |
| --- | --- |
| **Requester** | Register, submit tickets, view/comment/upload/download on **own tickets only**, reopen own resolved tickets |
| **Support Agent** | View queue, take ownership of unassigned Open tickets, comment, upload, and update status of **own assigned tickets** |
| **Team Lead** | Everything an agent can do, plus assign/reassign any non-resolved ticket, set priority (recomputes SLA), and view Team Lead Dashboard |
| **Admin** | Everything above, plus manage users, roles, categories, and global audit trail |

## Demo Accounts

After running the seed script (`npm run db:seed`), you can sign in with any of these accounts (or use the one-click quick sign-in buttons on the login page):

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@helpdesk.local` | `Admin123!` |
| **Team Lead** | `lead@helpdesk.local` | `Lead123!` |
| **Support Agent** | `agent@helpdesk.local` | `Agent123!` |
| **Support Agent 2** | `agent2@helpdesk.local` | `Agent123!` |
| **Requester** | `requester@helpdesk.local` | `Requester123!` |
| **Requester 2** | `requester2@helpdesk.local` | `Requester123!` |

## Database Schema

SQLite database managed via Prisma with all 8 tables:
`users`, `categories`, `tickets`, `messages`, `attachments`, `assignments`, `status_history`, `audit_log`.

## Setup & Running Locally

### Prerequisites
- Node.js 18+ (tested on Node 25)
- npm 9+

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Initialize & seed the database
```bash
npm run db:push
npm run db:seed
```

### 3. Start the backend API (port 4000)
```bash
npm run dev:server
```

### 4. Start the frontend (port 5173)
In a second terminal:
```bash
npm run dev:client
```

Open **http://localhost:5173** in your browser. Vite proxies `/api` requests to `http://localhost:4000`.

### Production Build (single server)
```bash
npm run build
npm start
```
When `client/dist` exists, Express serves both the REST API and the built React app from **http://localhost:4000** (and on your local Wi-Fi IP for mobile devices).

## Public 24/7 Cloud Deployment

HelpDesk Pro includes production-ready deployment configs for **Docker**, **Render** (`render.yaml`), and **Railway** (`railway.toml`).

> **Important:** Because HelpDesk Pro uses SQLite and stores uploaded attachments on disk, mount a **persistent volume at `/data`** so data survives restarts and redeploys.

### Environment Variables (see `server/.env.example`)
| Variable | Production Value | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production defaults |
| `JWT_SECRET` | *(strong random 48+ hex)* | Signs auth tokens (auto-generated in `render.yaml`) |
| `DATABASE_URL` | `file:/data/helpdesk.db` | SQLite path on persistent volume |
| `UPLOADS_DIR` | `/data/uploads` | Attachment storage on persistent volume |
| `SHOW_DEMO_ACCOUNTS` | `false` | Hides 1-click demo buttons on the public login page |
| `SEED_DEMO_DATA` | `false` | Set `true` only for a public showcase/demo |
| `ADMIN_EMAIL` | `admin@yourcompany.com` | Bootstraps your real Admin account on first start |
| `ADMIN_PASSWORD` | *(strong password, 8+ chars)* | Password for the initial Admin account |
| `CLIENT_ORIGIN` | `https://your-app.example.com` | Allowed CORS origin |

### Option A — Deploy on Render (Blueprint)
1. Push this project folder to a **GitHub** repository.
2. In [Render](https://render.com), click **New → Blueprint** and select your repo. Render automatically reads `render.yaml` (Docker build, 1 GB persistent disk at `/data`, auto-generated `JWT_SECRET`, health check at `/api/health`).
3. Enter your `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `CLIENT_ORIGIN` when prompted and click **Apply**.
4. Open the generated `https://*.onrender.com` URL from any laptop or mobile device!

### Option B — Deploy on Railway
1. Push this project folder to a **GitHub** repository.
2. In [Railway](https://railway.app), click **New Project → Deploy from GitHub repo** (auto-detects `Dockerfile` and `railway.toml`).
3. Add a **Volume** mounted at `/data`.
4. Set the environment variables above (generate `JWT_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
5. Click **Settings → Networking → Generate Domain** to get your public HTTPS URL.

### Option C — Run with Docker on Any Server / VPS
```bash
docker build -t helpdesk-pro .
docker run -d --name helpdesk-pro -p 4000:4000 \
  -v helpdesk_data:/data \
  -e JWT_SECRET="replace-with-random-secret" \
  -e ADMIN_EMAIL="admin@yourcompany.com" \
  -e ADMIN_PASSWORD="UseAStrongPassword123!" \
  helpdesk-pro
```
*(Put Caddy, Nginx, or Cloudflare in front for automatic HTTPS.)*

## Running Automated Tests

The test suite runs against an **isolated temporary SQLite database** (never modifies `dev.db`) and tests authentication, RBAC access control, invalid status transitions, mandatory resolution notes, attachment restrictions (file type, magic bytes, 5 MB limit), ticket search/filters, overdue SLA detection, and admin user deactivation:

```bash
npm test
```

## Project Structure

```
helpdesk-pro/
  package.json              # Root scripts
  server/
    prisma/
      schema.prisma         # SQLite + Prisma schema (8 tables)
      seed.js               # Demo accounts, categories, sample tickets
    src/
      app.js                # Express app (exported for tests)
      index.js              # Server entry point
      config.js             # Roles, statuses, priorities, SLA rules
      middleware/
        auth.js             # JWT verify & role guard
        upload.js           # Multer + magic-byte validation
        errorHandler.js     # Central error handler
      utils/
        workflow.js         # Allowed transitions, SLA calc, HD-YYYY-XXXX generator
        audit.js            # Audit log helper
      routes/               # auth, categories, users, tickets, dashboard, audit
    tests/
      api.test.js           # Automated API test suite (node:test + supertest)
  client/
    src/
      api.js                # Fetch client with JWT & authenticated downloads
      context/AuthContext.jsx
      components/           # Layout, Badges, ProtectedRoute, TicketTable
      pages/                # Auth, SubmitTicket, MyTickets, AgentQueue,
                            # TicketDetail, Dashboard, AdminPanel
```
