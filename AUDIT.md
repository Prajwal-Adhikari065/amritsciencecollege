# Application Audit Log

This file is the ordered audit checklist and the running record of verified
findings, changes, and validation. Work through each phase in order. Do not mark
the application production-ready while a required phase or external check is
unverified.

## Status key

- `NOT STARTED` — no audit work recorded.
- `IN PROGRESS` — current phase is being audited.
- `COMPLETE` — evidence and results are recorded below.
- `BLOCKED` — requires external credentials, infrastructure, or user approval.

## Ordered audit

### 1. Architecture and configuration inventory — COMPLETE

- [x] Map frontend, backend, database, auth, middleware, external services,
  deployment configuration, roles, and critical workflows.
- [x] Inventory environment variable names and configuration handling without
  reading or recording secret values.
- [x] Count routes and map each route to its handler and frontend caller.

**Findings and report**

- Workspace contains a Vite/React client, Express API, Supabase database/auth/
  storage migrations, and Cloudinary integration.
- Route declarations: 53 across `server/src/routes/campusRoutes.js` and
  `server/src/routes/verificationRoutes.js`.
- The 53 declarations are represented by 53 endpoint rows in
  `API_ENDPOINTS.md`, including route handlers and client functions.
- Roles observed in backend authorization: `student`, `staff`, `admin`, and
  `verification_reviewer`.
- Client config names: `VITE_API_URL`, `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_ANON_KEY`. Server config names: `NODE_ENV`, `PORT`,
  `CLIENT_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, and `CLOUDINARY_*`. Values were not inspected
  or copied into this report.
- Authentication uses Supabase email/password with PKCE in the client; the API
  validates bearer tokens through Supabase Auth and loads profile/role data
  from Supabase. Authorization guards protect student-verified writes and
  staff/admin/reviewer operations.
- Persistent data is in Supabase Postgres and Supabase Storage; public media
  is stored through Cloudinary. Explore resources are persisted by a new
  migration recorded in the sequential remediation log.
- Critical workflows mapped: account signup/sign-in; student ID verification
  and reviewer decisions; posts/stories and friends-only access; groups,
  comments, and per-post chat; notices/events; friend requests; reporting and
  moderation.
- No production deployment manifest/configuration (for example Render,
  Docker, or CI deployment config) was found in the inspected root structure.
  Production platform settings remain external and unverified.

### 2. API endpoint security inventory — COMPLETE

- [x] Inventory all methods, paths, handlers, authentication guards, and roles.
- [x] Verify authorization, object ownership, audience filtering, input
  validation, response exposure, upload constraints, rate limits, and error
  handling.
- [x] Record findings and endpoint classifications in this file.

**Endpoint classifications and report**

- Confirmed 53 route declarations: 50 campus routes and 3 verification routes.
  `API_ENDPOINTS.md` contains the corresponding endpoint inventory.
- Public reads: feed/stories, notices/events, groups and group discussions,
  and Explore. Authenticated-user operations: post interactions, comments,
  friends, profiles, saved content, and group chat. Verified-student writes:
  posts/stories/events, community posts/comments, and Explore. Staff/admin
  notice writes and admin/reviewer moderation and verification are guarded by
  role middleware.
- The API validates bearer tokens with Supabase Auth; roles and verification
  status are loaded from the database, not accepted from request fields.
  Reviewed controller mutations check ownership or scope the database
  operation to the current user. Friends-only posts and media are filtered
  before response; profile, saved-post, share, and comment paths also apply
  audience checks. Friendship row policies restrict reads, responses, and
  deletions to the involved users.
- Request validation includes bounded text fields, enumerations, UUID checks
  on sensitive chat/profile routes, supported file signatures, and per-route
  Multer count/field/part limits. General API traffic is limited to 300
  requests per IP per 15 minutes; writes are limited to 20 per IP per 15
  minutes, with a separate three-per-15-minute student-ID submission limit.
  JSON bodies are capped at 32 KB.
- Student ID objects are stored in a private bucket; reviewer previews use
  short-lived signed URLs and are logged. Group chat images are private and
  signed for authorized chat responses. Public event posters and community
  post attachments are explicitly public by design.
- Error responses avoid returning stack traces or provider errors to callers.
  Database/provider failures are logged server-side and returned as generic
  service-unavailable responses.
- Backend tests passed: 30 passed, 0 failed. These tests cover token/role
  checks, owner checks, friend-only visibility, group chat media validation,
  private post media, profile exposure, and malformed/oversized JSON. They do
  not replace live Supabase/RLS verification.

**Finding carried to Phase 9**

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | [campusRoutes.js](./server/src/routes/campusRoutes.js) | 70-79; [campusController.js](./server/src/controllers/campusController.js) 788 | Post uploads use memory storage with five files allowed at up to 25 MB each. The 25 MB aggregate limit is checked in the controller only after Multer has buffered all files, allowing a verified user to make one request allocate up to 125 MB before rejection. | 9/10 |

No direct authentication bypass, cross-user post mutation, friends-only
audience leak, or chat image authorization flaw was identified in the reviewed
route/controller paths. Live database policies and deployed storage settings
remain unverified and are covered in Phase 5.

### 3. Unused API and dead-code review — COMPLETE

- [x] Search all repository references before classifying endpoints or code.
- [x] Classify endpoints as ACTIVE, POTENTIALLY USEFUL, REDUNDANT, or DEAD.
- [x] Remove only confirmed dead/redundant code; update callers, tests, and docs.

**Findings and report**

- All 53 server routes have a handler and corresponding API reference row.
  Active frontend callers were found across Home, Groups, Friends, Profile,
  Settings, Explore, Events, Notices, and reviewer pages.
- Three API helpers currently have no frontend caller: deleting a saved
  collection and the standalone GET/POST community-post comments endpoints.
  The comment endpoints are covered by backend tests; the Groups UI currently
  uses the per-post chat instead. These endpoints are documented API
  capabilities, so their absence from the current UI does not establish that
  they are safe to remove. Classified as POTENTIALLY USEFUL, not DEAD.
- The legacy `/friends` page route redirects to the Home Friends panel, and the
  former Friends page component is absent. `/discussion` redirects to Groups.
  Both are compatibility redirects, not dead rendered pages.
- No confirmed dead code was found that could be removed without risking
  documented API compatibility. No code was changed in this phase.

### 4. Authentication and authorization audit — COMPLETE

- [x] Verify token validation, account roles, student verification, protected
  pages, ownership checks, admin/reviewer operations, and logout/session flows.
- [x] Exercise unauthorized and invalid-token behavior using isolated tests.

**Findings and report**

- Server middleware validates bearer tokens through Supabase `auth.getUser()`
  and derives roles and verification status from database rows. It does not
  authorize from client-supplied role, verification, or display-name fields.
- Protected routes are guarded server-side for authentication, verified
  student status, or allowed roles. Reviewer database RPCs independently check
  `auth.uid()` and the reviewer/admin role; their `SECURITY DEFINER` functions
  use an empty `search_path`, and execute privileges are restricted to
  authenticated users.
- RLS policies reviewed allow users to read/update their own profile, read
  their own roles, and submit only their own verification record. Friendship
  policies bind reads, request responses, and removal to the involved users.
  The service-role client performs other operations only after API checks.
- Client route guards check the Supabase session and reviewer role, but are
  treated only as navigation controls; the server repeats authorization.
  Session listeners are unsubscribed on component cleanup. Backend tests
  verify valid/invalid tokens, missing authentication, student verification,
  staff role gating, author ownership, and friend-request recipient checks.
- Sign-out is only available on the student-verification page, not from the
  main app/settings. Settings password/security forms explicitly state that
  they are previews and do not change account security. These are account
  management gaps rather than authorization bypasses; carry them to Phase 6
  for critical-flow/product-scope assessment.
- Supabase project-level email confirmation, password policy, MFA, and live
  migration/RLS state cannot be verified from repository code; retain as
  external checks for the final readiness decision.

No direct token-validation, role-escalation, or server-side authorization
bypass was found in the reviewed code. Live policy execution remains untested.

### 5. Database and storage audit — COMPLETE

- [x] Inspect schema, constraints, indexes, RLS/grants, storage policies,
  migrations, and transaction/race behavior.
- [x] Validate access boundaries with a separate non-production database or
  explicitly mark live-database checks BLOCKED.
- [x] Never modify production data.

**Findings and report**

- Initially reviewed all 20 timestamped migrations; remediation adds a new
  Explore persistence migration. Core tables use UUID keys, foreign
  keys, uniqueness/check constraints, and indexes for feeds, author lookup,
  comments, relationships, and verification queues.
- Campus content tables are RLS-enabled and revoke access from `public`, `anon`,
  and `authenticated`; API operations use the service role after controller
  authorization. Profiles, roles, and verification records have narrower
  authenticated policies/grants. Student ID storage is private; only reviewer
  API code creates 60-second previews and records access. Group chat images
  are private and API-signed. Public event posters, profile pictures, and
  community-post attachments are explicitly public.
- Friends-only post media is stored in private `post-images`; migration
  `20261216180000_private_post_media_storage.sql` restores the private bucket
  setting and removes the known public-read policy. Everyone media is delivered
  by Cloudinary. Migration order and storage policy state in the deployed
  Supabase project cannot be confirmed without a separate project.
- Verified student ID bytes are signature-checked in the API, but profile
  pictures upload directly from the browser and the bucket validates declared
  MIME types/size only. Treat server-side normalization/signature validation as
  low-priority hardening; no exploitable behavior was demonstrated.
- Several migration functions use `SECURITY DEFINER`; reviewed verification
  and chat functions use an empty `search_path` and fully qualified objects.
  Verification RPCs check the authenticated user or reviewer role. Count
  triggers are invoker functions; content tables expose no direct client write
  grants.
- No local Supabase test project or migration runner is configured. Live RLS,
  bucket contents/policies, migration history, Realtime settings, backups, and
  project Auth settings are BLOCKED for this repository-only audit; no live
  project was accessed or changed.
- Corrected stale statements in `DATABASE_CONFIGURATION.md`: notices/events
  are persisted, only Explore remains in process memory, student ID bytes are
  validated by the API, and notices/events lack explicit pagination.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 2 | ⚪ LOW | [SettingsPage.jsx](./client/src/pages/SettingsPage.jsx) and [profile_bio_and_avatars.sql](./supabase/migrations/20261211010000_profile_bio_and_avatars.sql) | 78, 108-111; 17-49 | Public profile-picture uploads trust the browser-declared MIME type; the public bucket checks the declared MIME and 5 MB size but does not inspect file bytes. | 8/10 |

No RLS bypass or unauthorized storage access was established from static
review. Deployment-specific access isolation remains unverified.

### 6. Frontend security and critical flows — COMPLETE

- [x] Review rendering, redirects, local storage, API token handling, exposed
  configuration, form validation, and role-specific navigation.
- [x] Test signup/login, post creation, friend-only visibility, chat, notices,
  events, groups, and verification flows where test infrastructure permits.

**Findings and report**

- Reviewed frontend routes, Supabase setup, the API client, login/verification,
  profile/settings, Home, Groups, and moderation pages. Main routes require a
  session; reviewer routes also check database roles. Server checks remain
  authoritative.
- No `dangerouslySetInnerHTML`, raw `innerHTML`, document-write, or
  user-controlled redirect was found. User content renders through React; group
  URL fields accept only HTTP/HTTPS, and external links use `rel="noreferrer"`.
  Media paths/URLs are generated by the API/storage providers.
- The browser contains only the public Supabase anon key and public Vite
  configuration. Supabase uses PKCE with persistent browser sessions; API
  requests attach bearer tokens when required. Cached API responses are
  session-scoped and keyed by the authenticated user ID. No service-role or
  Cloudinary secret was found in the client source inspected.
- File forms perform convenience checks, but server-side byte-signature checks
  are authoritative for API uploads. Profile-picture uploads are the exception
  and remain the storage hardening item recorded in Phase 5.
- The main app has no global sign-out action; sign-out is only available from
  the student-verification page. Settings password/security screens are
  explicitly nonfunctional previews. No frontend automated/browser test
  harness or non-production Supabase credentials are configured, so actual
  signup, upload, chat, and reviewer flows were not exercised in a browser.
  Keep these as production-readiness gaps rather than claiming UI verification.

No client-side injection or redirect vulnerability was identified by static
review. Browser-level workflows remain unverified.

### 7. Automated test coverage — COMPLETE

- [x] Run existing backend tests and add behavior-focused tests for verified
  fixes and important uncovered access boundaries.
- [x] Add/use a compatible frontend test runner only if required for meaningful
  frontend coverage.
- [x] Run database/integration tests only against an isolated test project.

**Findings and report**

- `npm --prefix server test`: 30 passed, 0 failed. The suite is
  `server/test/api-security.test.js`; it exercises route/controller behavior
  with mocked Supabase clients and a local HTTP server.
- Coverage includes authentication/authorization, content ownership and
  audience filtering, comment/chat media validation, profile restrictions,
  database-backed social actions, and malformed/oversized JSON.
- The suite emits a simulated “follow schema unavailable” log from its failure
  handling test; the related test and complete suite pass.
- There is no client test script or frontend test runner, no SQL migration
  test harness, and no isolated Supabase project configured. No test tooling
  was installed. Real RLS, storage, Realtime, and Auth flows remain untested.
- No production-code fixes were made during these phases, so no additional
  tests were required at this step.

### 8. Dependencies and deployment configuration — COMPLETE

- [x] Run dependency vulnerability audits for client and server lockfiles.
- [x] Review production CORS, security headers, request limits, secret
  management, HTTPS, and deployment settings.
- [x] Do not upgrade dependencies without a verified need and compatibility
  checks.

**Findings and report**

- `npm --prefix client audit --audit-level=moderate`: 0 vulnerabilities.
  `npm --prefix server audit --audit-level=moderate`: 0 vulnerabilities.
  Lockfiles exist for both projects; no dependency changes were warranted.
- Server environment examples contain placeholders only. `.gitignore` excludes
  local `.env` files; `git check-ignore` confirmed the client/server env files
  are ignored. Secret values were not read. The browser exposes only the
  expected public Supabase anon key; service-role and Cloudinary credentials
  are server-only by convention.
- API uses Helmet, a strict `CLIENT_ORIGINS` allowlist, a 32 KB JSON limit,
  bounded multipart parsing, and process-local request/write rate limits.
  Production startup fails if `CLIENT_ORIGINS` is empty. HTTPS termination,
  exact deployed origins, and secret-store configuration are external.
- No production deployment manifest, CI workflow, or migration deployment
  workflow was found. HTTPS, trusted proxy configuration, runtime environment,
  backup policies, and production secrets therefore cannot be verified.
- Express `trust proxy` is not configured. If deployed behind a reverse proxy,
  rate-limit keys may identify all clients as the proxy address; configure the
  exact trusted proxy hops/platform behavior before launch, rather than
  enabling unrestricted proxy trust.
- No dependency upgrades or deployment changes were made.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 3 | ⚪ LOW | [app.js](./server/src/app.js) | 32-37 | No trusted-proxy configuration is present; behind a reverse proxy, IP-based rate limits may be shared by all clients or require deployment-specific configuration. | 8/10 |

### 9. Performance and reliability — COMPLETE

- [x] Check pagination, query patterns, upload/resource limits, async error
  handling, memory cleanup, bundle size, and missing operational safeguards.
- [x] Fix only verified issues within scope.

**Findings and report**

- Most feed/chat queries have fixed caps, and several do not expose pagination
  beyond those caps. Notices and events were previously unbounded; the
  sequential remediation now adds stable, 50-record cursor pages.
- Explore entries are stored in a process-global array with no maximum or
  persistence. They disappear on restart and can grow in memory as verified
  users add entries.
- Post uploads allow five files at 25 MB each in Multer memory storage. The
  intended 25 MB aggregate cap is checked only after all files have been
  buffered, so the request can temporarily allocate up to 125 MB before
  rejection. This is the highest-priority code-level resource finding.
- Like/comment count triggers recalculate aggregate counts and write the
  parent row for every mutation. Concurrent writes to the same parent may
  calculate from overlapping snapshots and leave a stale count; no PostgreSQL
  concurrency test is available, so this remains a probable race, not a
  reproduced failure. Group anonymous numbering explicitly locks the parent
  post before assigning a number.
- Expired stories are cleaned in batches of 100 during story reads, and media
  cleanup is compensating work after database changes. Cleanup failures are
  logged, but orphaned objects can remain and need operational cleanup.
- Client API cache is bounded to 12 entries/30 seconds. Group chat aborts
  pending fetches and removes its Realtime channel on unmount. No broad
  async-error swallowing was found in reviewed controllers.
- Aggregate upload enforcement, Explore persistence, count-trigger updates,
  and notice/event cursor pagination were subsequently implemented during
  sequential remediation; see the progress below. The new migrations still
  require application and verification against a live Supabase project.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 4 | 🟡 MEDIUM | [campusController.js](./server/src/controllers/campusController.js) | 32, 2729-2745 | Explore data is unbounded process memory, can be exhausted by accumulated writes, and is lost on restart. | 9/10 |
| 5 | 🟡 MEDIUM | [persistent_social_posts.sql](./supabase/migrations/20261211050000_persistent_social_posts.sql); [instagram_post_card.sql](./supabase/migrations/20261212220000_instagram_post_card.sql) | 38-65, 81-108; 101-128 | Aggregate-count triggers may race on concurrent likes/comments and leave counters stale; this is unverified without a PostgreSQL concurrency test. | 7/10 |
| 6 | ⚪ LOW | [campusController.js](./server/src/controllers/campusController.js) | 1985-1993, 2112-2120 | Notices/events do not have explicit query bounds or cursor pagination; larger collections can produce large responses and the project row cap may truncate results. | 9/10 |

Finding 1 above also affects upload memory pressure. No performance
remediation was attempted without the corresponding test or
storage/pagination design. Upload-memory enforcement is suitable for a
focused follow-up; Explore persistence and live database concurrency testing
remain production blockers.

### 10. Final validation and production-readiness decision — COMPLETE

- [x] Run the complete available test suite, lint, dependency audits, and
  production build after all fixes.
- [x] Record results and blockers below; do not infer passing results.
- [x] Decide readiness only if critical findings are resolved and required
  external checks are verified.

## Prior work carried into this audit

- An initial read-only security review reported a potential public-read policy
  for the `post-images` Supabase bucket.
- The repository already contained a later migration that made this bucket
  private. A new forward migration,
  `supabase/migrations/20261216180000_private_post_media_storage.sql`, now
  reapplies the private setting and drops the public policy; earlier bucket
  migrations were also corrected to avoid reintroducing public access.
- Server test suite: 30 passed, 0 failed.
- Client and server `npm audit`: 0 vulnerabilities reported.
- Client lint and production build passed; lint reported two existing warnings
  and the build reported a large-chunk warning.
- The live Supabase migration state and production settings have not been
  inspected or changed.

## Final report

**Production-readiness decision: NOT READY FOR PRODUCTION**

No critical/high vulnerability was identified in the static review. All six
recorded findings have code-level mitigations, but production readiness is
blocked by unverified live Supabase migrations/RLS/storage/Realtime/Auth
settings; no staging project, deployment manifest/CI, trusted proxy
configuration, HTTPS settings, backup/restore test, or browser integration
test environment is available. The project must not be represented as
production-verified until these are resolved and exercised.

**Final validation**

- `npm --prefix server test`: 33 passed, 0 failed.
- `npm --prefix client run lint`: passed with two pre-existing warnings (unused `StrictMode`
  import in `main.jsx`; state update in effect in `VerificationReviewPage.jsx`).
- `npm --prefix client run build`: passed; generated JavaScript chunk is about
  699 KB minified and triggers Vite's 500 KB warning.
- Client and server production dependency audits: 0 known vulnerabilities.
- `git diff --check`: passed. No changes were staged or committed.
- The new PostgreSQL migration has not been run against a live or isolated
  database; no local PostgreSQL server tools are available. Apply it in staging
  and verify it before production use.

**Consolidated findings**

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | [campusRoutes.js](./server/src/routes/campusRoutes.js); [campusController.js](./server/src/controllers/campusController.js) | 70-79; 788 | Post upload middleware may buffer up to 125 MB before the 25 MB aggregate cap is checked. | 9/10 |
| 2 | ⚪ LOW | [SettingsPage.jsx](./client/src/pages/SettingsPage.jsx); [profile_bio_and_avatars.sql](./supabase/migrations/20261211010000_profile_bio_and_avatars.sql) | 78, 108-111; 17-49 | Public profile-picture uploads trust browser-declared MIME type; the bucket limits declared MIME and size but does not inspect bytes. | 8/10 |
| 3 | ⚪ LOW | [app.js](./server/src/app.js) | 32-37 | No trusted-proxy configuration; when deployed behind a proxy, IP-based rate limits may apply to all clients as one address. | 8/10 |
| 4 | 🟡 MEDIUM | [campusController.js](./server/src/controllers/campusController.js) | 32, 2729-2745 | Explore data is unbounded process memory, can grow with writes, and is lost on restart. | 9/10 |
| 5 | 🟡 MEDIUM | [persistent_social_posts.sql](./supabase/migrations/20261211050000_persistent_social_posts.sql); [instagram_post_card.sql](./supabase/migrations/20261212220000_instagram_post_card.sql) | 38-65, 81-108; 101-128 | Aggregate-count triggers may race on concurrent likes/comments and leave counters stale; not reproduced without PostgreSQL concurrency tests. | 7/10 |
| 6 | ⚪ LOW | [campusController.js](./server/src/controllers/campusController.js) | 1985-1993, 2112-2120 | Notices/events have no explicit query limits or cursor pagination; larger collections can produce large responses and hit the provider row cap. | 9/10 |

Other product gaps: there is no app-wide sign-out action, password/security
settings are previews only, and the current UI does not call three documented
API helpers (saved-collection deletion and standalone group comments). These
are recorded above and were not treated as confirmed dead code or security
vulnerabilities.

## One-by-one remediation progress

1. **Finding 1 — FIXED:** Added request-wide streaming memory accounting to
   post media upload storage. Requests exceeding 25 MB are rejected while
   multipart data is being read, before additional file bytes are retained.
   The exact limit and overflow are covered by
   `server/test/aggregateMemoryStorage.test.js`. The full server suite passed
   (31 tests) after this change.
2. **Finding 2 — FIXED IN CODE:** Profile picture bytes are validated and
   uploaded through the authenticated API; the new migration removes direct
   authenticated Storage upload/update policies. Apply
   `20261216190000_server_validated_profile_pictures.sql` in each deployed
   project to activate the policy change. The server suite (32 tests), client
   lint, and client build passed.
3. **Finding 3 — FIXED IN CODE:** Express trusts forwarded IPs only from the
   explicit `TRUSTED_PROXY_ADDRESSES` list; trust is disabled by default.
   Verified configured and unconfigured startup behavior. Each deployment
   still needs its exact proxy source IP/CIDR values.
4. **Finding 4 — FIXED IN CODE:** Explore items are persisted in
   `campus_explore_items`, RLS-enabled with service-role-only grants, and reads
   are capped at 1000 rows. The new migration must be applied in deployed
   projects. Backend tests pass after replacing the in-memory implementation.
5. **Finding 5 — FIXED IN CODE:** Replaced read/modify count triggers with atomic
   row increments/decrements and added a serializable counter reconciliation
   in a forward migration. A live PostgreSQL concurrency test is unavailable here;
   apply and verify the migration in a staging Supabase project.
6. **Finding 6 — FIXED IN CODE:** Notices and events now use stable cursor
   pagination with a 50-row page limit and UI controls to load older records.
   Focused tests cover multi-page retrieval and invalid cursors.

## Latest security review — Super-admin and ID-preview remediation

The following findings were reported together and are remediated in ranked
order. Each finding is marked only after its code and verification evidence are
recorded below.

| # | Severity | File | Lines | Vulnerability | Confidence | Status |
|---|----------|------|-------|---------------|------------|--------|
| 1 | 🟡 MEDIUM | [20261209000000_supabase_identity_verification.sql](./supabase/migrations/20261209000000_supabase_identity_verification.sql) | 12-16 | No `super_admin` role, protected role mutation RPC, or role-change audit trail. | 10/10 | COMPLETE |
| 2 | 🟡 MEDIUM | [campusRoutes.js](./server/src/routes/campusRoutes.js) | 163-170 | Privileged capabilities use coarse roles instead of explicit permissions. | 9/10 | COMPLETE |
| 3 | 🟡 MEDIUM | [20261209000000_supabase_identity_verification.sql](./supabase/migrations/20261209000000_supabase_identity_verification.sql) | 245-247 | No safe server-protected mechanism for assigning or changing roles. | 9/10 | COMPLETE |
| 4 | 🟡 MEDIUM | [verificationController.js](./server/src/controllers/verificationController.js) | 83-110 | Verification queue generates sensitive signed URLs for a batch of submissions. | 9/10 | COMPLETE |

### Remediation 1 — COMPLETE

- Added `super_admin` to the database role constraint.
- Added an append-only `role_change_audit` table for bootstrap, grant, and
  revoke actions.
- Kept the audit table and role-change records unavailable to browser roles;
  only the Supabase `service_role` has table access.
- No role is assigned by this migration. The owner must be bootstrapped once
  through a protected database operation, which is part of the next
  remediation.
- Validation: migration syntax reviewed and repository diff checked; live
  migration execution remains blocked until a staging/production Supabase
  project is available.

### Remediation 3 — COMPLETE

- Added `bootstrap_super_admin`, `grant_app_role`, and `revoke_app_role`
  database functions.
- The initial owner bootstrap function is executable only by `service_role`
  and rejects bootstrap after another super admin exists.
- Browser-role mutations are restricted to authenticated users with the
  `super_admin` role through `SECURITY DEFINER` RPC checks.
- Public/anonymous execute privileges are revoked for role-management RPCs.
- Self-demotion and removal of the final super admin are blocked.
- Every successful role grant/revoke/bootstrap is written to
  `role_change_audit`, with actor, target, role, reason, and timestamp.
- Direct `INSERT`, `UPDATE`, and `DELETE` privileges on `user_roles` remain
  absent from browser roles.
- Live RPC execution remains unverified until the migration is applied to a
  Supabase project and exercised in staging.

### Remediation 2 — COMPLETE

- Replaced privileged verification, report, and notice route role checks with
  explicit permissions: `review_identity`, `review_reports`,
  `publish_notices`, `manage_content`, and `manage_roles`.
- Added a centralized permission matrix in the Express authorization
  middleware.
- `super_admin` inherits all modeled permissions; staff, reviewers, and admins
  receive only their existing operational permissions.
- Updated the student-verification database RPC so super admins can also use
  the identity-review workflow.
- Permission separation is covered by a focused server test.

### Remediation 4 — COMPLETE

- Removed signed preview URL generation from the pending-submission list
  response.
- Added an explicit `GET /verification/submissions/:id/preview` endpoint.
- The preview endpoint validates the submission ID, requires an active pending
  submission, creates a 60-second signed URL, and records the access afterward.
- The frontend now displays an `Open student ID` button and requests a URL only
  when the reviewer explicitly opens that document.
- Sensitive preview responses are excluded from the API cache.

**Latest remediation validation**

- Server test suite: 34 passed, 0 failed.
- Frontend production build: passed.
- Frontend lint: passed with the existing `StrictMode` and verification-page
  effect warnings plus a chunk-size warning.
- Live Supabase migration and RPC execution remain external blockers and must
  be verified in staging or production before the remediation is considered
  database-verified.

**Follow-up re-test**

- Re-ran the complete server test suite: 34 passed, 0 failed.
- Re-ran frontend lint: passed with only the existing `StrictMode` unused
  import warning and the verification-page effect warning.
- Re-ran the frontend production build: passed; the existing large-chunk
  warning remains.
- Re-ran `git diff --check`: passed.
- A second read-only security review found no new vulnerabilities in the
  reviewed super-admin, permission, and sensitive-preview changes.

## Super-admin panel implementation

- Added an owner-only `/admin/super` React page guarded by both a frontend
  session/role check and server-side `manage_roles` permission.
- Added super-admin dashboard totals, account search, role grant/revoke,
  account suspension/unsuspension, password-reset delivery, and recent
  owner-action audit entries.
- Role changes continue to use protected Supabase RPC functions and may not
  bypass the role-change audit.
- Account suspension uses Supabase Auth ban duration and rejects
  self-suspension. Password reset is sent through Supabase to the account email.
- The initial owner role still requires applying the migration and a one-time
  `service_role` bootstrap SQL call with the owner's authenticated user UUID.

**Super-admin panel validation**

- Server test suite: 34 passed, 0 failed.
- Frontend lint: passed with existing warnings only.
- Frontend production build: passed.
- Follow-up security review found no vulnerabilities in the panel,
  account-control endpoints, role RPC integration, or audit handling.
- The live migration and one-time owner bootstrap still require Supabase
  execution before the panel can display or manage accounts.

## Role-change confirmation hardening

- Grant and revoke role buttons now open an explicit confirmation dialog.
- The owner must type the exact sentence, for example
  `Grant Staff` or `Revoke Verification Reviewer`.
- A reason is required and limited to 500 characters.
- The dialog can be canceled; no role mutation occurs before exact confirmation
  and reason validation pass.

## Password reset confirmation

- Password reset now requires the owner to type `Reset Password` in a
  confirmation dialog.
- The password-reset action does not require a reason.

## Password reset and admin navigation fixes

- Password reset now invokes Supabase recovery from the server's authenticated
  admin client rather than the current user's user-scoped client.
- Provider reset failures are logged server-side and returned to the owner with
  the provider message when available.
- The Super Admin header now includes a direct `Return to app` link.

## Password recovery fix

- Password-reset emails now redirect to `/reset-password` instead of `/login`.
- The login page detects Supabase `PASSWORD_RECOVERY` sessions and renders a
  new-password form.
- Password updates call `supabase.auth.updateUser`, sign the recovery session
  out, and return the user to `/login`.
- Regular users also have a `Forgot password?` flow on `/login`.

## Navigation performance adjustments

- Reduced the route progress indicator's artificial completion delay from
  650 ms to 180 ms.
- Changed the Explore page to render immediately and show per-data loading
  states instead of replacing the route with a full-screen loading screen.
- Existing 30-second session caching continues to make previously loaded pages
  immediate for the rest of that cache period.
- 34 server tests and the frontend production build pass after these changes.

## Profile loading optimization

- Profile navigation no longer waits for posts, saved posts, stories, and
  follow counts before showing the profile identity and header.
- The profile header loads through `includePosts=false`, while posts and
  follow counts load as a separate progressive request.
- Saved posts and stories are no longer full-page blockers.
- Follow counts now use database head counts instead of downloading the
  relationship rows and counting them in the API process.
- Supabase must allow
  `https://amritsciencecollege.onrender.com/reset-password` in Redirect URLs.

## Verified student ID lookup

- Added a super-admin-only `View ID card` action to account management.
- Viewing a card requires typing `View ID Card` and providing a reason.
- The backend loads the user's latest submitted ID regardless of verification
  status, creates a 60-second signed URL, and records the access in both
  sensitive-document access logs and the owner audit log.
- The signed URL is not stored permanently or exposed in account listings.

## Student ID lookup error triage

- The lookup now distinguishes missing submission records, unavailable
  verification tables, Storage preview failures, sensitive-audit failures,
  and owner-audit failures.
- Existing migration reruns remain safe and add `admin_preview_requested`
  plus `id_card_viewed` audit actions where supported.
