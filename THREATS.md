# TrustVault Threat Model (`THREATS.md`)

This document describes the concrete attack vectors considered when designing TrustVault, how the server enforces each defense, and which automated tests in `backend/tests/security-gates.test.ts` prove them.

---

## Threat Matrix

| ID | Threat / Attack Vector | How TrustVault Stops It | Proving Test (`backend/tests/security-gates.test.ts`) |
|---|---|---|---|
| **T1** | **IDOR / Guessing Document IDs**: An authenticated user swaps a document ID in `/api/documents/:id`, `/view`, or `/download` to reach someone else's private file. | `resolveDocumentAccess()` in `backend/src/routes/documents.ts` validates `mongoose.isValidObjectId(id)`, then checks `owner_id === userId` or an active grant in `permissions` (`revoked_at: null`) on every request. Returns `403` if unauthorized, `404` if nonexistent/invalid. | `G1: User B cannot access User A private file (403)` and `G1: Changing document ID to unknown or unauthorized returns 403 or 404` |
| **T2** | **Direct Storage / Public Bucket Exposure**: A user tries to fetch uploaded files directly from S3 or local storage URLs. | `S3PrivateStorage` (`@aws-sdk/client-s3`) and `LocalPrivateStorage` (`backend/src/storage/storage.ts`) store objects under random UUID `storage_key`s in a private bucket/directory. No public URLs or presigned URLs are ever returned; all reads stream through Express after G1/G2 checks. | Enforced by architecture (`backend/src/app.ts` never exposes `storageDir` or S3 URLs). |
| **T3** | **Permission Escalation (`view` → `download`)**: A `view`-only recipient calls `/api/documents/:id/download` directly or tries to grant themselves `download` via `POST /api/documents/:id/shares`. | `/download` rejects `access.permission !== 'download'` with `403`. `POST /shares` validates input with Zod (`shareSchema`) and enforces `owner_id === user.id \|\| user.role === 'admin'`. | `G3: Permission levels are enforced (view cannot download; download can; only owner changes sharing)` |
| **T4** | **Stale Access After Revocation (G2)**: A revoked user replays a previously copied `/view` or `/download` URL, or relies on browser caching. | Revocation sets `revoked_at = new Date()` in MongoDB immediately. Every file endpoint queries `revoked_at: null` and sends `Cache-Control: no-store, no-cache, must-revalidate, private`. | `G2: Owner revokes access -> previously working links immediately return 403` |
| **T5** | **Unauthorized Sharing, Revocation, or Deletion (G4)**: A recipient or third party calls `POST /shares`, `DELETE /shares/:userId`, or `DELETE /api/documents/:id`. | All management endpoints verify `owner_id === req.user.id \|\| req.user.role === 'admin'` on the server before any mutation, returning `403` otherwise. | `G4: Recipient cannot share or manage someone else document (403)` |
| **T6** | **Audit Log Snooping**: A non-owner queries `/api/audit?documentId=<otherDocId>` to learn who viewed or shared a confidential document. | `backend/src/routes/audit.ts` checks document ownership when `role !== 'admin'` and returns `403` if the caller does not own the requested `documentId`. | `G5: Non-owner reading private document audit log is denied (403)` |
| **T7** | **Audit Trail Tampering / Deletion (G5)**: An attacker calls `PUT`/`PATCH`/`DELETE /api/audit` or attempts Mongoose `updateOne`/`deleteOne` on `audit_logs`. | 1. HTTP layer rejects all non-`GET` methods on `/api/audit` with `405 Method Not Allowed`.<br>2. Mongoose pre-hooks on `AuditLogSchema` reject all update/delete queries.<br>3. Every entry is SHA-256 hash-chained (`previous_hash` → `entry_hash`) and verified by `GET /api/audit/verify`. (In MongoDB Atlas, the app user should also be restricted to `insert`/`find` on `audit_logs`.) | `G5: HTTP and Mongoose attempts to modify or delete audit entries are rejected` and `G5: Hash chain verifies cleanly and detects tampering when a hash is modified` |
| **T8** | **Session Hijacking & Password Attacks**: Brute-forcing passwords, replaying destroyed sessions, or forging client roles. | Passwords are hashed with **Argon2id** (`argon2.argon2id`). Registration hardcodes `role: 'user'`. Sessions are managed server-side via `express-session` + `connect-mongo` (`HttpOnly`, `SameSite=Lax`, `secure` in production) and destroyed on logout. | Enforced in `backend/src/services/crypto.ts`, `backend/src/routes/auth.ts`, and `backend/src/app.ts`. |

---

## Document Expiry Threat Analysis

| Threat | Attack Method | Mitigation | Proving Test (`backend/tests/expiry.test.ts`) |
|---|---|---|---|
| **Expiry Bypass via Old IDs / URLs** | Owner or recipient replays a previously working `/view` or `/download` URL after `expiresAt`. | `resolveDocumentAccess()` checks `isDocumentExpired(doc, now)` on **every** request and returns `410 Document Expired` for everyone (including the owner). | `denies owner and all recipients immediately on expiry even before background worker runs` |
| **Client Clock Manipulation** | User sets their browser/OS clock backward to keep the frontend countdown green and continue accessing the file. | Frontend countdown is purely visual; all expiry timestamps (`expires_at`) are stored in UTC and evaluated against the server's authoritative clock (`config.nowProvider()`). | `denies owner and all recipients immediately on expiry even before background worker runs` |
| **Background Worker Delay / Failure** | Background scheduler hasn't run yet when `expiresAt` passes, or multiple workers race. | Request-time expiry check in `resolveDocumentAccess()` denies access immediately even if `expiry_status` is still `ACTIVE`. The worker uses atomic `findOneAndUpdate({ expiry_status: 'ACTIVE', ... })` so `DOCUMENT_EXPIRED` is emitted at most once. | `processes expiry idempotently in background worker, emits exactly one DOCUMENT_EXPIRED event, and keeps audit chain valid` |
| **Unauthorized Expiry Extension / Reactivation** | Recipient calls `PATCH /api/documents/:id/expiry` or owner tries to extend an already expired document. | `PATCH /:id/expiry` enforces owner-only (`403` for recipients) and rejects already-expired documents (`400`). | `uploads with 1h expiry...` and `denies owner and all recipients immediately on expiry...` |
| **Concurrent Access During Expiry** | A `/view` or `/download` request is already streaming at the exact millisecond `expiresAt` is reached. | Requests authorized *before* `expiresAt` may finish streaming their in-flight response; every request arriving at or after `expiresAt` is rejected (`410`). | Architectural boundary documented; request-time gate enforced. |

---

## Known Boundary / Limitation

Once an authorized user legitimately views or downloads a document, software cannot prevent out-of-band capture (e.g., taking a screenshot or saving a local copy). TrustVault's guarantee is that **the server immediately stops granting any further view, download, or metadata access upon revocation**, and every prior access is recorded in the tamper-evident audit trail.
