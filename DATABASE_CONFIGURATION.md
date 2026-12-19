# Database and Security Architecture — Version 2

**Status:** Supabase Auth, verification, posts, stories, notices, events,
groups, group chat, and Explore resource persistence are implemented through
versioned migrations.
**Scope:** Amrit Campus, a single-college social platform for student talents,
groups, official notices, and events.

## Executive decision

Use **Supabase Auth and managed PostgreSQL** with versioned SQL migrations and
one modular Express API. The browser may use the Supabase public anon key for
Auth and narrowly scoped verification-status/ID-submission operations protected
by RLS; it must never receive the service-role key or a raw database
credential. Keep profile writes, content, and moderation operations behind
Express.

For the current project size, keep a modular monolith rather than starting
with microservices. Use PostgreSQL constraints and transactions for data
integrity, application-level authorization for business rules, and add
Row-Level Security (RLS) selectively as defense in depth. Store media outside
PostgreSQL; public post photos/videos may use public object storage, while
student ID images must remain private.

Selected implementation stack:

- Supabase Auth for open email/password registration and token issuance.
- Supabase PostgreSQL with reviewed SQL migrations under `supabase/migrations`.
- Supabase JS SDK for token verification and narrowly scoped Auth/Storage
  actions. ID uploads pass through Express for byte-signature validation
  before Storage; the service-role key is server-only and bypasses RLS.
- Private Supabase Storage for student ID images. The bucket is private and
  inaccessible to browser clients; Express validates and uploads images, and
  only the reviewer endpoint may issue audited, 60-second preview URLs.
- Cloudinary for public feed photos/videos, with each public URL saved in the
  post row. Keep Cloudinary credentials server-only; only verified-student
  uploads may reach the API. Friends-only post media and student ID images
  stay in private Supabase Storage.
- Keep the existing Express API as the only path for campus content writes.

This design intentionally avoids an early microservice split, a separate
search cluster, and storing duplicated counters. Add those only when measured
requirements justify their operational cost.

## Decision review (four lenses)

### 1. Challenge the recommendation

PostgreSQL is a strong fit, but “modern apps use PostgreSQL” is not enough
reason by itself. The actual reasons here are relationships among students,
skills, groups, posts, reactions, staff notices, and event registrations, plus
the need for transactions and database-enforced uniqueness.

The recommendation also has real costs and limitations:

- A managed database adds recurring cost, provider dependency, network
  configuration, backup ownership, and an operational component that the
  current in-memory prototype does not have.
- PostgreSQL cannot make the current unauthenticated API safe. If public
  writes and missing role checks remain, persistence makes abuse durable.
- Prisma or any ORM does not provide authorization automatically. Unsafe raw
  SQL and flawed endpoint rules remain unsafe.
- Normalization limits update anomalies, but joins and migrations add
  complexity. Denormalized counters or caches may eventually be warranted for
  measured hot queries, but should not be the source of truth at launch.
- RLS can add protection, but a policy configured against the wrong database
  role can be bypassed. It is not a substitute for application authorization.
- A relational model is not a reason to put large photos or video files in
  PostgreSQL; that would increase backup, storage, and delivery costs.

**Decision after challenge:** retain PostgreSQL, but treat the provider,
identity system, and Confession policy as open decisions. Start with one
managed Postgres instance and one API; do not adopt extra infrastructure only
to appear “modern.”

### 2. Evaluate from multiple perspectives

| Perspective | Need / concern | Design consequence |
| --- | --- | --- |
| Student sharing talent | Low-friction posting, useful discovery, control over profile visibility | Separate profile and skill records; make Explore searchable; collect optional profile fields only when useful. |
| Student reading content | Clear distinction between student content and official college notices | Separate notice records and publisher roles; never imply an ordinary post is an official notice. |
| Confession author | Clear, honest explanation of who can identify them | Confessions are anonymous to other students, not the platform; retain account attribution for moderation and state this clearly before posting. |
| Staff publishing notices | Reliable publication, corrections, expiry, and accountability | Restrict writes to verified staff roles; keep status, publisher, and timestamps; audit edits/publication. |
| Moderator | Ability to report, review, remove, and appeal abuse without broad access to identity data | Separate moderation permissions and audit actions; strictly restrict account-linked identity-card access. |
| Student using mobile data | Fast, small responses and safe media loading | Cursor pagination, thumbnail/transcoded media delivery, private object storage, and no unbounded API lists. |
| Small campus IT/operator team | Recoverability, manageable costs, understandable deployment | Managed Postgres, automated backups with tested restore, one deployable API, and migration automation. |
| Developer | Safe changes without production drift | Versioned migrations, separate environments/credentials, CI migration tests, and parameterized data access. |

### 3. Identify research and product gaps

The technical sources establish database and security practices; they cannot
answer these campus-specific questions. Confirm them before selecting a
provider or launching:

1. **Identity:** Supabase Auth is selected for open registration. The frontend
   requires sign-in for app pages; public content API reads remain open. Only
   ASCOL students whose ID cards are manually reviewed can create content.
   Reviewers must have a separate
   `verification_reviewer` role. Define appeals/re-submission, account
   closure, and the legal limit (if any) on retaining an ID image linked to an
   account.
2. **Jurisdiction and hosting:** What privacy/data-residency rules apply, and
   which cloud regions/providers are acceptable to the college?
3. **Scale and budget:** Expected active students, concurrent feed usage,
   upload volume, and monthly hosting budget are unknown. Do not select
   instance size or replicas before obtaining estimates and then measuring
   usage.
4. **Confession policy:** The selected policy is anonymous to peers, not the
   platform; account attribution is retained for accountability. Define which
   moderators may request attribution and the report/removal/appeal workflow.
5. **Content authority:** Which staff roles can publish, edit, expire, or
   remove notices and events? Can student clubs publish events?
6. **Recovery targets:** What are acceptable recovery point objective (data
   loss window) and recovery time objective (restoration time)? Who tests
   restores?
7. **Media rules:** Which file/video formats, size limits, retention rules,
   and moderation process are acceptable?
8. **Data lifecycle:** What are the retention, account deletion, export, and
   correction requirements for student profiles, posts, and moderation data?

Hosting jurisdiction, reviewer assignment, account closure, and applicable ID
image-retention limits remain open. Supabase/Auth selection and peer-only
Confession anonymity are no longer provisional.

### 4. Compare alternatives and tradeoffs

| Decision | Option | Advantages | Costs / risks | Assessment for this app |
| --- | --- | --- | --- | --- |
| Primary database | PostgreSQL | Relational constraints and transactions fit memberships, reactions, registrations, and staff workflows; mature indexing and full-text search | Requires managed service, migrations, backups, and connection management | **Choose.** Best balance for the relationships and integrity requirements. |
| Primary database | MongoDB/document store | Flexible documents and convenient nested reads | Relationships, unique membership/reaction rules, and multi-entity reporting need additional modeling; flexibility does not remove validation needs | Do not choose just because posts look like documents; no current need offsets the relational tradeoffs. |
| Primary database | SQLite | Minimal setup and excellent local development | Single-file/local deployment is less suitable for multiple API instances and managed production operations | Useful for tests/prototyping, not the production system of record. |
| Authentication | Supabase Auth | Managed signup, password handling, email confirmation, and token issuance | Provider configuration and project dependency; authorization still belongs to the API/database policies | **Selected.** Keep app roles and verification status in PostgreSQL, not user-editable metadata. |
| Data access | Supabase JS SDK + reviewed SQL migrations | Fits the selected provider and enables RLS-backed profile/verification operations | RLS and service-role boundaries need careful tests; domain operations can become implicit if not isolated | **Selected for the identity/verification foundation.** Keep content APIs behind Express and migrations explicit. |
| Data access | Prisma ORM + migrations | Generated client and schema workflow can reduce repetitive CRUD | Adds a second schema/query layer alongside Supabase tooling | Not selected for the initial integration; reconsider only if the team benefits from it for domain repositories. |
| Data access | `node-postgres` + SQL migrations | Transparent SQL and small runtime abstraction | More hand-written mapping/validation; developers must consistently parameterize queries | Viable later for server-only domain repositories; no inherent security advantage over correctly used Supabase SDK queries. |
| Data access | Browser access through Supabase Data API | Simple Auth and RLS-based user-scoped operations | Every exposed table and policy becomes client-facing | Used only for verification-status/own-role reads and Auth; keep profile writes, ID upload/submission, campus content, and moderation behind Express. |
| Authorization | Express service checks only | Fits the current API boundary and is straightforward to reason about | A missed check can expose records; requires systematic tests and consistent helpers | Required baseline. Apply checks to every route and derive user identity server-side. |
| Authorization | PostgreSQL RLS | Can constrain rows even if a query omits a filter | Easy to misconfigure; table owners and bypass roles can evade policies; connection identity/context must be managed safely | Add selectively as defense in depth after authenticated authorization tests exist. |
| Media storage | PostgreSQL byte columns | One system to back up | Expensive database/backup growth and poor media delivery characteristics | Avoid for user photos/videos. |
| Media storage | Private object storage | Scales media separately; signed URLs can enforce access and expiry | Adds upload validation, storage policy, and lifecycle configuration | **Choose** when media upload is implemented; not needed until then. |
| Verification evidence | Keep an ID image linked to the account | Supports manual ASCOL verification and accountability for policy violations | The image is highly sensitive personal data; compromise or insider misuse could cause serious harm | This is the requested policy. Store it only in encrypted private object storage, keep the object reference linked to the user, and restrict/audit every access. Define account-closure and legal-retention rules before launch. |
| Confession identity | Do not retain account attribution | Strongest platform-level anonymity and least retained identity data | Conflicts with accountability and limits investigation of serious abuse | Not selected. |
| Confession identity | Retain account attribution privately | Enables targeted moderation while keeping identity out of normal feeds | Confession is not platform-anonymous; creates insider-access and privacy risks | **Selected product behavior:** anonymous to peers only. Persist `author_user_id` for each confession and expose it only through a separately authorized, audited moderation workflow. |

Provider and identity policy decisions are recorded above. Hosting jurisdiction,
account lifecycle, and data-retention requirements still require campus
approval.

## Supabase email confirmation redirects

Set `VITE_APP_URL` in the frontend deployment environment to the public HTTPS
origin, including no path, for example
`https://amrit-campus.example.com`. The signup page uses this value for
Supabase's `emailRedirectTo` destination and falls back to
`window.location.origin` for local development.

In Supabase, add both the public verification URL and local development URL
under **Authentication > URL Configuration > Redirect URLs**:

- `https://amrit-campus.example.com/verify-student`
- `http://localhost:5173/verify-student`

Set the Supabase **Site URL** to the public frontend origin. Redeploy the
frontend after changing `VITE_APP_URL`; Vite environment variables are baked
into the production build.

## Reassessment of v1 and the current application

The initial PostgreSQL choice was appropriate, but its security section did
not make the current API's risks clear enough. PostgreSQL itself cannot
compensate for missing application authentication or authorization.

| Current state observed in the repository | Risk if a database were added without changing the API | Required before production |
| --- | --- | --- |
| CORS now uses `CLIENT_ORIGINS`; Helmet, JSON body limits, and in-memory request/write rate limits are configured. Express trusts forwarded IPs only from `TRUSTED_PROXY_ADDRESSES`. | This narrows browser access and basic abuse, but CORS is not authentication and process-local limits do not protect a multi-instance deployment. | Set exact proxy source IPs/CIDRs when deployed behind a reverse proxy; use a shared rate-limit store/gateway if horizontally scaled. |
| Supabase Auth signup/login UI, bearer-token verification, database-backed roles/status, and fail-closed verified-student guards are implemented. | Protected features require the migrations, project keys, and trusted roles to be configured in Supabase. | Configure Supabase secrets, assign trusted reviewer/staff roles, and test the complete lifecycle before launch. |
| Post authorship comes from `req.user`; profiles and social posts use Supabase tables after their migrations are applied. | Client-supplied identity is not trusted; however, schema setup and production configuration still need verification. | Keep foreign keys to authenticated users; do not accept role, author ID, or email changes from profile payloads. |
| Public confession responses omit author identity; the controller keeps account attribution internally. Verification submissions and reviewer actions have database tables and audit records. | These protections depend on applying the migrations and assigning trusted roles correctly. | Keep attribution out of public queries, use only restricted review endpoints, and verify audit records and storage policies in the deployed project. |
| Notices, events, Explore resources, group posts, and chat use Supabase after their migrations are applied. | Persistence and private chat behavior depend on applying the corresponding migrations and verifying the deployed Supabase project. | Apply and verify all current migrations, including group-chat Realtime/Storage policies, before launch. |
| Notices and events use stable 50-record cursor pages; several other list endpoints retain fixed caps. Rate limits are process-local. | The paginated endpoints bound per-request reads without hiding older records. Other fixed-cap feeds cannot fetch beyond their existing caps; process-local limits reset on restart and do not coordinate across instances. | Consider pagination for other capped feeds as product needs require, and use a shared rate-limit store/gateway if the API is horizontally scaled. |
| Student ID images, friends-only post media, and community chat images use private Supabase buckets; everyone post media uses Cloudinary public URLs. API uploads validate file signatures and enforce size limits, including profile pictures. | Public URLs are accessible to anyone who has them; private signed links expire after one hour. Cloudinary's free plan has 25 monthly credits shared across storage, delivery, and transformations. | Apply migrations in order, configure Cloudinary API credentials, and verify audience-specific storage/API visibility. Never store student ID images in a post-media service. |

These are architectural gaps identified from the current source, not a claim
that a production system has been penetration-tested. The current API should
remain development-only.

## Data model

Use UUID primary keys for externally addressable records and UTC
`timestamptz` timestamps. Normalize entities that have independent lifecycles
and use foreign keys for relationships. Do not copy display names, program
names, group titles, or skill names into every content row.

### Identity, profiles, and talent discovery

- **`auth.users` / `profiles`** — Supabase Auth owns account credentials and
  email state; `public.profiles.id` references the Auth UUID and stores only
  public profile fields plus server-controlled verification status. Never
  duplicate password hashes or accept roles/status from user metadata.
- **`student_verification_submissions`** — user ID, private object-storage key
  for the submitted ASCOL identity card, review status, submission/review
  timestamps, and reviewer user ID. Keep the image outside PostgreSQL in an
  encrypted private bucket; never put the image, ID number, or a permanent
  public URL in ordinary API payloads or logs. Only specifically authorized
  verification/moderation staff should be able to view it, through a
  short-lived access path with every access audited. The requested policy is
  to keep the image linked to the account for accountability; account-closure
  handling and any legally required maximum retention remain decisions to
  make before launch.
- **`profiles`** — one-to-one `user_id` primary/foreign key, display name,
  optional bio, optional program ID, and profile visibility. Store only fields
  the product needs.
- **`programs`** — normalized program/department lookup; profiles reference it
  rather than repeating free-form program names.
- **`skills`** and **`user_skills`** — normalized skill labels and a composite
  `(user_id, skill_id)` key. Include visibility and, only if useful, a
  proficiency level. This supports Explore talent discovery without putting
  skill lists into a profile JSON blob.

### Community and campus content

- **`groups`** — unique slug, name, description, visibility, posting policy,
  and whether it is predefined. Seed General, Discussion, Confession, and the
  interest groups from an idempotent migration, not from per-request code.
- **`group_members`** — composite `(group_id, user_id)` key, membership role,
  and join time. Enforce membership and moderator permissions on the server.
- **`posts`** — `id`, nullable `group_id`, authenticated `author_user_id` for
  every post including Confession, body, moderation status, and timestamps. A
  null group can represent the campus feed; a group ID scopes a group post.
  Public queries must omit the author ID for Confession posts, while the
  restricted moderation path can resolve it. Add a check or application rule
  that permits peer-anonymous posting only in a group configured for it.
- **`post_skills`** — composite `(post_id, skill_id)` relation for Explore
  filters; use the shared `skills` table.
- **`post_media`** — post ID, private object key, media type, byte size, and
  display order. Keep the actual image/video bytes out of the database.
- **`post_reactions`** — `(post_id, user_id)` unique key for one like per
  account. Compute like counts from this table; do not increment a client-
  supplied count or store redundant counters initially.
- **`comments`** — post ID, authenticated author ID, optional parent comment
  ID, body, moderation status, and timestamps. A self-reference supports
  replies without repeating comment data.
- **`campus_notices`** — official notice title/body, institution name/address,
  issue date, signatory name/designation, publisher ID, and creation time. The
  API verifies the publisher's staff/admin role.
- **`campus_events`** — title, description, category, start time, optional
  public poster path/URL, publisher, and creation time. Image posters can carry
  all event details without requiring manually entered text.
- **`reports`** and **`moderation_actions`** — separate report queue and
  restricted moderation audit history. Store minimal reasons and actor IDs;
  limit access and define retention.

For Confession, state clearly that posts are anonymous **to other students**,
not to the platform: every post retains the verified author's account ID for
accountability. Normal feed queries and the normal runtime database role must
not return that ID for anonymous posts. Put identity lookup behind a separately
authorized, audited moderation path. Never expose the author reference in
normal API responses, logs, analytics, or search indexes. Explain this policy
to students before enabling Confession.

## Integrity and query design

Use database constraints as a second line of defense: `NOT NULL`, foreign
keys, unique keys, check constraints, and explicit delete behavior. PostgreSQL
constraints protect integrity even when writes come from more than one code
path. For multi-row actions—such as creating an anonymous post plus its
restricted attribution—use one transaction.

Add only indexes that support actual queries:

- `posts(created_at DESC, id DESC)` for the campus feed.
- `posts(group_id, created_at DESC, id DESC)` for group timelines.
- `group_members(user_id, group_id)` for a student's memberships.
- `post_reactions(user_id, post_id)` plus the unique reaction key.
- `comments(post_id, created_at, id)` for comment pagination.
- `campus_events(created_at DESC, id DESC)` and
  `campus_notices(created_at DESC, id DESC)`.
- `user_skills(skill_id, user_id)` and `post_skills(skill_id, post_id)`.
- PostgreSQL full-text GIN index for Explore text search if query volume and
  search needs justify it.

Paginate feeds with a stable cursor such as `(created_at, id)` and a bounded
page size. Avoid returning an unbounded table. Fetch profile/tag data with
joins or batched queries instead of per-post lookups. Review actual query
plans before adding more indexes; indexes improve reads but add write/storage
overhead.

## Security configuration

### Trust boundaries and authorization

1. The browser uses Supabase Auth and the public anon key for narrowly scoped
   verification-status/own-role reads protected by RLS; it uses Express for
   profile, ID upload/submission, content, and moderation APIs. The browser
   never connects to PostgreSQL with database credentials.
2. Verify Supabase access tokens server-side with `auth.getUser(token)`.
   Load roles and student-verification status from PostgreSQL; never trust
   user-editable Auth metadata or a claimed email suffix as proof of enrollment.
3. Enforce authorization in backend service/controller logic on every request:
   student, group moderator, official staff, and administrator are distinct
   capabilities. Derive the acting user from verified session/token claims,
   never the request body.
4. The Supabase service-role key bypasses RLS and is powerful. Keep it only in
   the backend secret store; every API path using it must enforce roles and
   ownership before querying. Do not expose it to browsers or use it as a
   substitute for authorization.
5. Add RLS to user-scoped tables only when its policies can be correctly
   exercised and tested. If enabled, test as the actual runtime role: owners,
   superusers, and `BYPASSRLS` roles can bypass policies, and a table with RLS
   but no applicable policy is default-deny. RLS is defense in depth, not a
   substitute for endpoint authorization.

### Sessions, passwords, and browser protections

- Supabase Auth owns password hashing, recovery, email confirmation, and token
  issuance. Configure strong password and email-confirmation settings in the
  Supabase project; never store the service-role key in the browser.
- Persist browser sessions in `localStorage` so users remain signed in between
  visits. Use Supabase's PKCE flow and refresh-token rotation, and enforce a
  strict Content Security Policy to reduce token theft via XSS.
  JavaScript-readable tokens remain a residual risk; evaluate a server-side
  HttpOnly-cookie architecture before handling higher-risk data.
- Requests use bearer tokens rather than ambient cookies, so CSRF is not the
  primary risk; validate CORS/Origin and use HTTPS. Do not expose signed ID
  previews except through the reviewer API, and keep their lifetime short.
- Set an explicit CORS origin allowlist. CORS is not an authorization
  mechanism. Add security headers, request-size limits, schema validation,
  and rate limits for authentication, posts, reactions, search, and uploads.

### Database, secrets, and operations

- Require TLS with server certificate verification for remote DB connections.
  Keep the database off the public internet; use a private network and
  provider firewall rules.
- Use separate credentials for development, test, migrations, and production.
  Put secrets in deployment secret management, rotate them, and keep them out
  of source control, frontend environment variables, logs, and error messages.
- Use parameterized queries/ORM parameters; do not concatenate user input into
  SQL or dynamic order-by clauses.
- Use one bounded pool per API process and a provider-compatible pooler where
  needed. Set connection, idle, and query timeouts; monitor pool saturation.
- Encrypt provider backups, enable point-in-time recovery if available, set a
  recovery objective, and test restore procedures. Log administrative and
  moderation actions, but never log passwords, session IDs, confession
  attribution, or full private content by default.
- Student ID uploads pass through Express, which validates image signatures,
  and the bucket also limits size and declared MIME types. Student ID previews
  are served only through the reviewer API, with an access log and a 60-second
  signed URL. Profile pictures are uploaded directly from the browser and do
  not receive equivalent server-side signature validation.

## Migration and deployment flow

1. Create a Supabase project in a college-approved region. Configure the
   frontend site URL and allowed redirect URL ending in `/verify-student`;
   configure the desired email-confirmation and password settings.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the frontend
   environment. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` only in the backend secret store. The
   service-role key must never be copied into a `VITE_` variable or committed.
   Create a Cloudinary free account, then set `CLOUDINARY_CLOUD_NAME`,
   `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` only in backend secrets.
   The free plan does not require a credit card, but it has monthly usage
   limits. Do not expose Cloudinary credentials to the browser.
3. Apply all SQL migrations under `supabase/migrations` in timestamp order to a
   non-production project first. In particular, apply
   `20261211020000_post_images.sql` and
   `20261211030000_post_video_support.sql` before
   `20261211050000_persistent_social_posts.sql`, then apply
   `20261212090000_public_post_media_urls.sql` and
   `20261212100000_public_posts_cloudflare_r2.sql` and
   `20261212110000_public_posts_cloudinary.sql`, then
   `20261212210000_campus_stories.sql`,
   `20261212220000_instagram_post_card.sql`,
   `20261216145000_post_captions_and_descriptions.sql`, and
   `20261216150000_persistent_campus_notices.sql`, then
   `20261216151000_persistent_events_and_posters.sql`, followed by the remaining
   migrations in timestamp order, including
   `20261216180000_private_post_media_storage.sql` and
   `20261216190000_server_validated_profile_pictures.sql`,
   `20261216200000_persistent_explore_items.sql`, and
   `20261216210000_atomic_social_counts.sql`. The profile-picture
   migration removes direct authenticated upload/update policies; profile
   images are uploaded through the API after signature validation. The original post-media
   bucket is private; friends-only media is delivered through short-lived
   signed URLs, while public media uses Cloudinary. The new storage migration
   also corrects the bucket setting for projects where earlier migrations have
   already run. Notices and events use stable, 50-record cursor pages. The
   post-card migration
   adds carousel media, reply/comment-like relationships, saved collections,
   post sharing, follow/favorite state, profile usernames, and post labels.
   The caption/description migration adds a separate description field and
   permits text-only posts with either a caption or a description.
   The campus-notices migration stores official notices and their formal
   heading, issue date, address, signer, and designation in Supabase.
   The events migration stores event details in Supabase and creates a public
   poster bucket; only the backend service role can upload event images.
   The profile screen reads follower counts and connection lists from
   `campus_follows`, saved posts from `campus_saved_posts`, and only shows
   unexpired stories as active stories; it does not treat expiring stories as
   permanent highlights.
   Cloudinary is configured separately
   because SQL migrations cannot create Cloudinary accounts or API credentials.
   Verify RLS, private ID storage access, public Cloudinary post/story URLs,
   signed friends-only media delivery,
   friend-request permissions, reviewer URL expiry, and audit entries using
   separate student/reviewer accounts.
4. Assign `verification_reviewer` and `staff` roles using a trusted
   administrator process only; never grant role mutation to clients.
5. Add a separate test project/database; never use production student IDs for
   routine tests.
6. Define the remaining domain schema and create reviewed, immutable
   migrations. Seed only stable reference data such as prebuilt groups and
   skills; do not seed example student posts, notices, profiles, or events.
7. Run migrations in CI against an empty database and a previous-schema
   upgrade fixture; run authorization and data-isolation tests using the
   runtime DB role.
8. Deploy additive schema changes first, then compatible API code; backfill
   data in bounded batches; remove old columns only in a later migration.
9. Apply production migrations once through CI/CD using the migration
   credential. Do not run development reset/generation commands against
   production.
10. Monitor query latency, pool usage, failed authorization, moderation
    actions, storage growth, and backup/restore health.

Do not add read replicas, a search service, or microservices until metrics or
product requirements show a need. For a single-college launch, a managed
PostgreSQL primary plus object storage and a single API service is a simpler,
safer operational baseline.

## Implementation priority for this repository

1. **Identity foundation:** apply the Supabase identity/verification migration,
   configure Auth and private Storage, assign reviewer roles securely, and
   validate the end-to-end ID review flow.
2. **Content persistence:** apply the Explore and community post, discussion,
   visibility, Realtime chat, chat-identity, and atomic counter migrations in
   timestamp order; the chat also requires its private Storage bucket and
   `realtime.messages` policies. Apply
   `20261212220000_instagram_post_card.sql` after the story migration before
   using carousel posts, threaded comments, collections, friend shares, or
   follow/favorite controls.
3. **Before student launch:** implement broader moderation/reporting, review
   data-retention/account-closure rules, and production security monitoring.
4. **Media safety:** retain server-side file signature validation, keep
   friends-only media private, and never store image/video bytes directly in
   database columns. Public media URLs are permanent and shareable; Cloudinary
   usage is limited by the free plan and any paid plan selected later.

## Sources checked

Guidance reviewed for this version:

- [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [PostgreSQL indexes](https://www.postgresql.org/docs/current/indexes-intro.html)
- [OWASP Database Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Database_Security_Cheat_Sheet.html)
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [Prisma Migrate: development and production](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production)
- [node-postgres connection pooling](https://node-postgres.com/features/pooling)

This is an architecture recommendation based on the cited guidance and the
current repository state, not a compliance certification or penetration-test
report.
