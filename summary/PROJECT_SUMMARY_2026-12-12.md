# Amrit Campus — Project Summary

**Updated:** 12 December 2026  
**Purpose:** Human and AI handoff describing the current implementation, setup
state, and next work.

## Project at a glance

Amrit Campus is a campus social application for student posts, stories, groups,
events, official notices, and student discovery. The current stack is:

- **Client:** React 19, Vite, Tailwind CSS, React Router.
- **API:** Node.js and Express.
- **Identity/data:** Supabase Auth, PostgreSQL, and Storage.
- **Public post media:** Cloudinary. Friends-only media and student ID images
  remain in private Supabase Storage.

The app has a branded campus identity and a mobile/desktop layout. Some content
areas still use in-memory server data, so the project is not yet fully
persistent or production-ready.

## Completed functionality

### Authentication, profiles, and settings

- Supabase email/password sign-up and sign-in, authenticated app routes, and
  server-side token verification.
- Student ID submission and restricted verification-review flows. Content
  creation is guarded by database-backed student verification and roles.
- Profile bio, avatar, program, college, and verification state; avatar files
  use the `profile-pictures` bucket.
- Profile and Settings are separate pages. Settings includes appearance,
  personal details, and account-security screens. Email/password change
  controls are currently frontend-only and do **not** change Supabase
  credentials.
- Persistent light/dark theme selection.
- The temporary local dummy sign-in/profile preview was removed. Do not
  reintroduce it as a production or auth workaround.

### Social feed, posts, and media

- Compact feed composer opens a post/story composition dialog.
- Text, photo, and video posts with previews; the caption prompt is
  “Describe your feelings”. Images are limited to 5 MB, videos to 25 MB, and
  posts to five media files subject to the API's 25 MB combined limit.
  Supported file signatures are validated server-side.
- Public (`everyone`) media uploads use Cloudinary, with the permanent media
  URL recorded in Supabase. Friends-only media remains private in Supabase
  Storage and is served through signed URLs after audience checks.
- Post cards show author metadata, username/verification status, relative
  dates, profile photos, media carousels, and post actions. Profile photos are
  also used in Stories.
- Persistent posts, likes, comments, saved posts, and per-account feed hides.
- Comment replies and comment likes, saved collections, friend-to-friend
  sharing, follow/favorite preferences, and location/audio labels are wired
  into the post-card APIs.
- Post authors can edit/delete their posts; users can report posts and hide
  posts from their own feed. Moderation routes are restricted to reviewers or
  admins.
- Changing an existing media post’s audience is restricted because a public
  media URL cannot reliably be made private after publishing.

### Stories, friends, and profile

- Stories are separate from posts, support text/photo/video and audience
  choices, and expire after 24 hours.
- Friend requests support pending/accepted/declined states; Friends-only posts
  and stories require an accepted friendship.
- The Profile page has a compact social layout, avatar/bio/stats, a three-column
  post grid, Posts/Reels/Saved/Tagged tabs, follower/following lists, and
  active-story viewing. Stories are not presented as permanent highlights.
- Tagged posts are not supported by a tagging data model yet; the profile
  shows an explicit unavailable state.

### Navigation, branding, and loading

- The supplied campus logo is used in the app’s branded surfaces.
- The first data load uses a logo splash screen; later route changes use a
  slim progress indicator rather than repeating the full-screen splash.
- Client GET responses are cached per account for a short period within a tab;
  successful writes invalidate the cache. Profile summaries avoid fetching
  posts unless the full profile is requested.

## Database migrations

These SQL files are present locally under `supabase/migrations`, in timestamp
order:

1. [`20261209000000_supabase_identity_verification.sql`](../supabase/migrations/20261209000000_supabase_identity_verification.sql) — profiles, roles, identity verification, and reviewer auditing.
2. [`20261211010000_profile_bio_and_avatars.sql`](../supabase/migrations/20261211010000_profile_bio_and_avatars.sql) — profile bio/avatar fields and avatar storage policies.
3. [`20261211020000_post_images.sql`](../supabase/migrations/20261211020000_post_images.sql) — initial post image storage.
4. [`20261211030000_post_video_support.sql`](../supabase/migrations/20261211030000_post_video_support.sql) — video media support and upload limits.
5. [`20261211040000_friends_and_post_reports.sql`](../supabase/migrations/20261211040000_friends_and_post_reports.sql) — friendships and post reports.
6. [`20261211050000_persistent_social_posts.sql`](../supabase/migrations/20261211050000_persistent_social_posts.sql) — posts, likes, comments, saved posts, feed hides, and private post media.
7. [`20261212090000_public_post_media_urls.sql`](../supabase/migrations/20261212090000_public_post_media_urls.sql) — public media URL/provider columns.
8. [`20261212100000_public_posts_cloudflare_r2.sql`](../supabase/migrations/20261212100000_public_posts_cloudflare_r2.sql) — intermediate R2/provider schema change retained in migration history.
9. [`20261212110000_public_posts_cloudinary.sql`](../supabase/migrations/20261212110000_public_posts_cloudinary.sql) — Cloudinary provider constraints and public-media rules.
10. [`20261212210000_campus_stories.sql`](../supabase/migrations/20261212210000_campus_stories.sql) — separate, expiring story storage.
11. [`20261212220000_instagram_post_card.sql`](../supabase/migrations/20261212220000_instagram_post_card.sql) — carousel media, threaded comments/comment likes, collections, shares, follows/favorites, usernames, and post labels.

**Remote database status:** Local migration files do not prove what has been run
in Supabase. Check the target project’s migration history before applying
anything. The latest post-card migration was not confirmed as applied during
the last implementation work; its related profile and feed features require
that schema. An earlier Cloudinary public-image test was reported successful.

## Configuration and operational notes

- Frontend configuration example: [`client/.env.example`](../client/.env.example).
- Backend configuration example: [`server/.env.example`](../server/.env.example).
- Supabase service-role and Cloudinary credentials belong only in the backend
  environment/secret manager. Never place them in `VITE_` variables or commit
  them.
- Public Cloudinary media is accessible to anyone with its URL. The Cloudinary
  free plan has monthly shared credits; it is not unlimited storage.
- Read [`API_ENDPOINTS.md`](../API_ENDPOINTS.md) for routes and
  [`DATABASE_CONFIGURATION.md`](../DATABASE_CONFIGURATION.md) for database,
  migration, and deployment guidance.

### Useful local commands

- Start client: `npm --prefix client run dev`
- Start API: `npm --prefix server start`
- Run client lint/build: `npm --prefix client run lint` /
  `npm --prefix client run build`
- Run API tests: `npm --prefix server test`

## Remaining work and known limitations

### Before production or a broader student launch

1. Verify and apply any missing Supabase migrations in order, first in a
   non-production project. Confirm Auth redirect/email settings, Storage
   policies, Cloudinary server credentials, and trusted staff/reviewer roles.
2. Exercise authorization with separate student, accepted-friend,
   non-friend, reviewer, and admin accounts. Verify friends-only media URLs,
   post/report access, reviewer URL expiry, and audit records in the deployed
   environment.
3. Add a reviewed retention and account-closure policy for student ID images
   and verification records; keep moderation and security monitoring ready
   before opening posting broadly.
4. Notices, events, group posts, and Explore resources still use in-memory
   server data and are lost on restart. Move them to database repositories and
   migrations.
5. Keep frontend and API docs in sync with actual deployed schema and
   behavior. `PRODUCT_OVERVIEW.md` and the starter `README.md` files may not
   reflect all of the newer persistence and media changes.

### Product/functionality gaps

- There is no post-tagging model; the Tagged profile tab is informational only.
- Profile routes show the signed-in user’s own profile; a public profile route
  for viewing another member’s page is not implemented.
- Email/password update screens are not connected to Supabase Auth.
- Cloudinary free-tier capacity/credits require monitoring; public URLs should
  not be treated as private or unlimited.
- The client build emits a bundle-size advisory. Lint has two existing
  warnings: an unused `StrictMode` import in `main.jsx` and a state update
  inside an effect in `VerificationReviewPage.jsx`.

## Last known validation

- Client production build: passed.
- Client lint: passed with the two warnings listed above.
- Server API/security suite: 24 tests passed on the last server test run.
- Browser: the profile layout and profile interactions were checked using a
  local preview before its dummy sign-in/mock data were removed. The browser
  now returns to the normal login page.

## Important handoff cautions

- Do not assume migrations are applied remotely; verify before relying on
  database-backed UI.
- Do not expose service-role or Cloudinary secrets, and do not ask users to
  paste them into chat.
- The worktree had pre-existing untracked project files and a deleted root
  `index.html` during recent work. Inspect Git status before cleanup and do
  not discard unrelated changes.
