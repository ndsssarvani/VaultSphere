# VaultSphere

Secure document-sharing system with **server-enforced authorization (G1)**, **immediate revocation (G2)**, **view vs. download permission enforcement (G3)**, **owner/admin-only management (G4)**, and a **tamper-evident, append-only audit trail (G5)**.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| Backend | Node.js + Express.js + TypeScript |
| Database | MongoDB Atlas (Mongoose ODM) |
| Authentication | Argon2id + Express Sessions (`connect-mongo`) |
| File Storage | Private S3-compatible storage (`@aws-sdk/client-s3`) or persistent MongoDB GridFS (`HybridGridFsStorage`) |
| Validation | Zod |
| Testing | `tsx --test` (`node:test`) + Supertest + `mongodb-memory-server` |
| Deployment | Vercel (Frontend) + Render (Backend) |

## Quick Start (Local Development)

1. **Install dependencies**:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```
2. **Configure environment** (`backend/.env`):
   Set `MONGODB_URI`, `SESSION_SECRET`, and (optionally) `S3_*` variables from `backend/.env.example`.
3. **Run the security gate test suite** (uses `mongodb-memory-server`, no external DB needed):
   ```bash
   npm test
   ```
4. **Start dev servers**:
   ```bash
   npm --prefix backend run dev
   npm --prefix frontend run dev
   ```

## Deployment (Vercel + Render + MongoDB Atlas + Private S3)

- **Backend (Render)**: Configured via `render.yaml` (`rootDir: backend`, `npm install && npm run build`, `npm start`, `healthCheckPath: /api/health`). Set `MONGODB_URI`, `SESSION_SECRET`, `FRONTEND_ORIGIN`, and `S3_*` environment variables in Render.
- **Health Check (`GET /api/health`)**: Reports database connection state, active storage backend (`s3` or `local` / GridFS), and uptime (`200 OK` when connected, `503` if degraded).
- **Persistent Storage Without S3**: When `S3_*` variables are not configured, `HybridGridFsStorage` automatically stores uploaded files in private **MongoDB GridFS** (`vault_files`) with local disk fallback, ensuring files survive cloud restarts and remain private behind G1/G2/expiry checks.
- **Frontend (Vercel)**: Configured via `vercel.json`. Update the `/api/*` rewrite destination in `vercel.json` to your Render backend URL so `/api/*` requests stay same-origin for `HttpOnly` session cookies.

## Document Expiry & Retention Policy

- **Authoritative Expiry**: Owners can set a preset duration (`1h` to `30d`), a custom future date/time (stored in UTC), or `No Expiry`. Once `now >= expires_at`, the backend immediately denies all `/view` and `/download` requests (`410 Document Expired`) for owners and recipients alike, even before the background scheduler runs.
- **Idempotent Background Worker**: `backend/src/services/expiryWorker.ts` periodically transitions expired documents to `EXPIRED` atomically and emits exactly one `DOCUMENT_EXPIRED` audit event.
- **Retention Separation**: Expiration blocks all application access to file contents while preserving document metadata and the append-only audit trail. Physical file deletion is not performed automatically on expiry so audit history remains verifiable.
- **MongoDB Atlas Backup & Least-Privilege Policy**: Enable MongoDB Atlas automated snapshots on your cluster for point-in-time recovery, and restrict the application's audit-writing database role to `insert` and `find` on `audit_logs` (no `update` or `delete` privileges). Daily dashboard refresh only changes the frontend query window and never deletes historical records.

## Live Deployment & Repository

- **Live Frontend (Vercel)**: https://trust-vault-ten-peach.vercel.app
- **Live Backend API (Render)**: https://trustvault-bapd.onrender.com
- **GitHub Repository**: https://github.com/ndsssarvani/VaultSphere

## Security Documentation

- [THREATS.md](./THREATS.md) — Threat model and test mapping
- [PROMPTS.md](./PROMPTS.md) — AI prompt/correction log
