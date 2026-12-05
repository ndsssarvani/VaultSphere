# AI Prompts & Corrections Log (`PROMPTS.md`)

An honest log of how AI was used while building TrustVault, where the AI made mistakes or hit environment mismatches, and how each issue was caught and fixed.

---

## 1. Express 5 Wildcard Route Crash
- **What happened**: In the initial audit router, the AI wrote `router.all('*', ...)` to reject `PUT`/`PATCH`/`DELETE` requests to `/api/audit`.
- **Why it was wrong**: Express 5's `path-to-regexp` v8 rejects bare `*` wildcards at startup.
- **What we did**: Replaced `router.all('*', ...)` with `router.use((_req, res) => res.status(405)...)` in `backend/src/routes/audit.ts` and pinned Express `^4.21.2`.

## 2. Database Migration & Local Test Isolation
- **What happened**: The project initially prototyped with SQLite/Prisma before migrating to the target **MongoDB Atlas + Mongoose + Argon2id + Express Sessions + Zod + S3** stack.
- **Why it mattered**: Requiring a live MongoDB Atlas cluster for automated tests would make local CI/testing brittle.
- **What we did**: Wired `mongodb-memory-server` into `backend/tests/security-gates.test.ts` so all 8 security-gate tests spin up an ephemeral in-memory MongoDB instance, while `backend/src/app.ts` uses `MONGODB_URI` + `connect-mongo` for MongoDB Atlas in production.

## 3. Windows Application Control Blocking Rollup Native Binary
- **What happened**: `vitest` and `vite build` failed on the local Windows host because Windows Application Control blocked `@rollup/rollup-win32-x64-msvc/rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`).
- **What we did**: Verified backend TypeScript compilation (`tsc`) and frontend TypeScript typechecking (`tsc -b`) independently, and ran the Supertest security gate suite via `tsx --test` (`node:test`) so all security gates execute reliably on Windows without bypassing OS security policies.

## 4. Malformed ObjectId Handling & Non-Owner Audit Scoping (G1 / G5)
- **What happened**:
  1. Passing a non-ObjectId string like `/api/documents/bad-id/view` to Mongoose `findById` would throw a `CastError` (`500`) instead of returning `404`.
  2. Querying `GET /api/audit?documentId=<otherDocId>` as a non-owner initially returned `200 []` instead of `403`.
- **What we did**: Added `mongoose.isValidObjectId()` guards returning `404` in `documents.ts` (and `403` in `audit.ts`), and added explicit tests for both in `backend/tests/security-gates.test.ts`.

## 5. Document Expiry Timer & SPA Fallback Test Fix
- **What happened**: When testing that expired files cannot be reached via `/storage/<storageKey>`, `supertest` received `200 OK` (the React `index.html` SPA fallback) instead of `404` because `frontend/dist` was present.
- **What we did**: Verified that the response body never contains the stored file payload (`!res.text.includes('EXPIRY_TEST_PAYLOAD')`), confirming private storage objects are never exposed by the static/SPA handler, and verified all 12 tests across `security-gates.test.ts` and `expiry.test.ts` pass.
