# AI Prompts & Corrections Log (`PROMPTS.md`)

An honest, dated log of how AI was used during the development of VaultSphere (originally named TrustVault), what the AI got wrong (especially around authorization, access control, and the audit trail), what was changed, and the corresponding commits.

---

## 1. 2026-12-05 — Initial Security Gates, Authorization & Audit Scoping (`G1`, `G4`, `G5`)
- **Commit**: [`edf4fc2`](https://github.com/ndsssarvani/TrustVault/commit/edf4fc2)
- **What was asked**: Implement server-side authorization (`G1`), owner-only sharing/revocation (`G4`), and an append-only audit trail (`G5`) with tests.
- **What the AI produced**: Initial Express + Mongoose routes where `GET /api/audit?documentId=<otherDocId>` filtered `document_id IN (ownedDocs)`, and `documents.ts` checked `doc.owner_id !== req.user.id` for share/revoke/delete.
- **What was wrong with it**:
  1. Querying another owner's `documentId` on `/api/audit` returned `200 OK` with `[]` instead of explicitly refusing unauthorized access (`403 Forbidden`).
  2. Passing a malformed non-ObjectId string to `DocumentModel.findById()` would throw a Mongoose `CastError` (`500`) instead of `404`.
  3. Express 5's `router.all('*', ...)` wildcard in the audit router threw a `path-to-regexp` error at startup.
- **What was done instead**: Added `mongoose.isValidObjectId()` guards returning `404` in `documents.ts` and `403` in `audit.ts`, enforced explicit `403` when a non-owner probes `/api/audit?documentId=...`, allowed `owner || admin` for `G4` management, and replaced `router.all('*')` with `router.use(...)` returning `405 Method Not Allowed`. Verified with `security-gates.test.ts` (`9/9` passing).

## 2. 2026-12-05 — Local Test Isolation vs. MongoDB Atlas & Windows Rollup Binary
- **Commit**: [`edf4fc2`](https://github.com/ndsssarvani/TrustVault/commit/edf4fc2)
- **What was asked**: Set up automated integration tests and frontend build for React + Vite + TypeScript + MongoDB.
- **What the AI produced**: Configured `vitest` and `vite build` as the default test and build runners.
- **What was wrong with it**: On this Windows host, Windows Application Control blocked loading the unsigned native binary `rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`), causing `vitest` and `vite build` to fail locally.
- **What was done instead**: Kept `tsc -b` typechecking for the frontend, switched the backend test runner to `tsx --test` (`node:test` + `supertest` + `mongodb-memory-server`) so all security tests execute cleanly without bypassing OS security policies, and used `esbuild` for local `frontend/dist` bundling while keeping `vercel.json` / `render.yaml` for cloud deployment.

## 3. 2026-12-05 — Document Expiry Timer & SPA Fallback Storage Test
- **Commit**: [`6ddece6`](https://github.com/ndsssarvani/TrustVault/commit/6ddece6)
- **What was asked**: Enforce automatic document expiry on the backend even before the background scheduler runs, and verify expired files cannot be reached via direct storage paths.
- **What the AI produced**: Implemented `resolveDocumentAccess()` with request-time expiry checks (`410 Document Expired`) and a test asserting `GET /storage/<storageKey>` returns `404`.
- **What was wrong with it**: When `frontend/dist` exists, `app.ts` serves `index.html` as the React SPA fallback for unknown non-`/api/*` routes, so `GET /storage/<key>` returned `200` (HTML) rather than `404`, causing the test to fail.
- **What was done instead**: Verified in `backend/tests/expiry.test.ts` that `GET /storage/<key>` never returns the stored confidential file payload (`!res.text.includes('EXPIRY_TEST_PAYLOAD')`), and verified all `12/12` expiry + security gate tests pass using a controllable `nowProvider` clock.

## 4. 2026-12-05 — ThreeUI Landing Page Integration & Vector Title Adaptation
- **Commits**: [`34c0c50`](https://github.com/ndsssarvani/TrustVault/commit/34c0c50), [`fcb7cef`](https://github.com/ndsssarvani/TrustVault/commit/fcb7cef), [`c978a36`](https://github.com/ndsssarvani/TrustVault/commit/c978a36)
- **What was asked**: Integrate `VantaRiftLandingPage` from ThreeUI and adapt its branding and hero title to TrustVault while keeping the exact vector font style.
- **What the AI produced**: First replaced the text labels, leaving the hero `<svg class="title-art">` drawing `VANTA RIFT`, and on the next attempt replaced the SVG paths with `<text font-family="Georgia">`.
- **What was wrong with it**: `<text>` lost the sharp geometric vector aesthetic and broke the CSS `.title-top path:first-child` stroke-tracing animation.
- **What was done instead**: Authored custom geometric SVG `<path>` glyphs for `TRUST` (stroke-traced `.title-top`) and `VAULT` (solid `.title-bottom`) matching the original `viewBox="0 0 520 224"` proportions and animations.

## 5. 2026-12-05 — Audit Hash Chain False-Positive After Schema Evolution (`G5`)
- **Commits**: [`463d2c7`](https://github.com/ndsssarvani/TrustVault/commit/463d2c7), [`bed469c`](https://github.com/ndsssarvani/TrustVault/commit/bed469c)
- **What was asked**: Extend the audit log with `result` (`SUCCESS` / `DENIED`), `correlation_id`, denied access logging, and CSV history export.
- **What the AI produced**: Updated `computeAuditHash()` to unconditionally include `result` in the canonical JSON payload.
- **What was wrong with it**: Pre-existing audit entries created earlier in the running server session (before `result` was added to the hash payload) failed `verifyAuditChain()`, triggering a false `AUDIT INTEGRITY WARNING: Tampering detected at sequence #1!` on `/audit`.
- **What was done instead**: Updated `computeAuditHash(..., includeResult)` and `verifyAuditChain()` to check `Boolean(row.correlation_id)` so pre-migration entries verify against their original canonical fields while all new entries verify with `result` included—preserving strict tamper detection without false positives.

## 6. 2026-12-05 — Timezone-Aware Daily Activity Refresh
- **Commit**: [`dcffaa0`](https://github.com/ndsssarvani/TrustVault/commit/dcffaa0)
- **What was asked**: Automatically refresh Recent Activity at midnight in the user's local timezone (default `Asia/Kolkata`) while preserving all older audit history.
- **What the AI produced**: Implemented `getTimezoneDayBoundsUtc()` in `backend/src/routes/audit.ts` and midnight/visibility/polling refresh hooks in `DashboardPage.tsx`, plus `backend/tests/daily-activity.test.ts`.
- **What was checked & verified**: Confirmed that `datePreset=today` uses `[startOfTodayUtc, startOfTomorrowUtc)` in the configured timezone, `Yesterday` and `All History` remain intact after midnight rollover, and `GET /api/audit` never writes duplicate audit entries. All `15/15` tests across 4 test suites pass.

## 7. 2026-12-06 — CSP/HSTS Hardening & Explicit T2/T8 Threat Verification
- **Commit**: [`a41746f`](https://github.com/ndsssarvani/TrustVault/commit/a41746f)
- **What was asked**: Audit the complete TrustVault implementation, close any remaining security-hardening or threat-test gaps, and verify everything passes cleanly.
- **What was improved**: Added `Content-Security-Policy` and production `Strict-Transport-Security` headers in `backend/src/app.ts`, added explicit `T2` (no `storage_key` leak in API responses and no direct `/storage/<key>` payload exposure) and `T8` (`HttpOnly` + `SameSite=Lax` cookies, forged `role: 'admin'` rejection, and security header assertions) tests in `backend/tests/security-gates.test.ts`, and mapped them in `THREATS.md`.
- **What was checked & verified**: All `17/17` tests across 5 backend test suites pass, TypeScript builds succeed with zero errors, and both local and live (Vercel + Render) deployments respond cleanly.

## 8. 2026-12-06 — Deployment Health Check, Frontend SPA Serving & End-to-End Verification
- **Commit**: [`51de8de`](https://github.com/ndsssarvani/TrustVault/commit/51de8de)
- **What was asked**: Strengthen Testing & Verification and Documentation & Deployment.
- **What was improved**: Added `GET /api/health` in `backend/src/app.ts` and `healthCheckPath: /api/health` in `render.yaml`, documented health checks in `README.md`, and added `backend/tests/deployment-and-spa.test.ts` covering `/api/health`, frontend SPA route/bundle serving, and a full end-to-end user journey (`register -> upload -> view -> share -> upgrade -> download -> revoke -> verify -> logout`).
- **What was checked & verified**: All `20/20` tests across `6` test suites pass cleanly.

## 9. 2026-12-06 — Modal Portal Layering, Blob Preview & Persistent GridFS Storage
- **Commits**: [`65075d8`](https://github.com/ndsssarvani/TrustVault/commit/65075d8), [`d3431dd`](https://github.com/ndsssarvani/TrustVault/commit/d3431dd), [`ac15478`](https://github.com/ndsssarvani/TrustVault/commit/ac15478)
- **What was asked**: Ensure the document viewer's title and close button remain visible above the sticky navigation header, fix blank PDF/image iframe previews, and ensure uploaded documents persist across server restarts without requiring S3.
- **What was wrong**: `<main>` had `z-10`, trapping `z-50` modals behind the `z-30` sticky header; raw `<iframe src="/api/documents/:id/view">` rendered JSON `404` errors as `Pretty-print` when local files were missing; and `LocalPrivateStorage` lost files across ephemeral cloud restarts.
- **What was done instead**: Portaled `ViewerModal`, `ShareModal`, and `ExtendExpiryModal` to `document.body` at `z-[100]`, added `frame-src 'self' blob:` to CSP and `blob:` fetch previews with clear error banners in `ViewerModal.tsx`, and implemented `HybridGridFsStorage` (MongoDB GridFS + local fallback) in `backend/src/storage/storage.ts`. All `20/20` tests pass across `6` suites.
