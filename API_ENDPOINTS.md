# Campus API reference

The API is mounted at `/api` by `server/src/app.js`.

- Local base URL: `http://localhost:3000/api`
- Configure another base URL with `client/.env`:
  `VITE_API_URL=https://your-api-host/api`
- JSON responses use `{ "success": true, "data": ... }`. Errors use
  `{ "success": false, "message": "..." }`.
- Frontend request functions are in `client/src/services/campusApi.js`.
- Backend route declarations are in `server/src/routes/campusRoutes.js`.
- Backend handlers are in `server/src/controllers/campusController.js`.
- Request guards are in `server/src/middleware/authz.js`.
- Supabase token verification is in `server/src/middleware/supabaseAuth.js`.
- Verification reviewer routes are in `server/src/routes/verificationRoutes.js`.
- The initial Supabase migration is in
  `supabase/migrations/20261209000000_supabase_identity_verification.sql`.
- Friend connections and post-report storage are defined in
  `supabase/migrations/20261211040000_friends_and_post_reports.sql`.
- Persistent posts, likes, comments, saved posts, feed hides, and private post
  media are defined in
  `supabase/migrations/20261211050000_persistent_social_posts.sql`.
- Public-media URL/provider schema is defined by the timestamp-ordered
  migrations `20261212090000_public_post_media_urls.sql`,
  `20261212100000_public_posts_cloudflare_r2.sql`, and
  `20261212110000_public_posts_cloudinary.sql`.
- Private post/story media storage is enforced by
  `supabase/migrations/20261216180000_private_post_media_storage.sql`; public
  media remains on the configured public media provider.
- Profile picture uploads are byte-signature validated by the API, and direct
  authenticated Storage upload policies are removed by
  `supabase/migrations/20261216190000_server_validated_profile_pictures.sql`.
- Separate, 24-hour stories are stored by
  `supabase/migrations/20261212210000_campus_stories.sql`.
- Instagram-style post-card metadata and interactions are stored by
  `supabase/migrations/20261212220000_instagram_post_card.sql`.
- Separate post captions and descriptions are stored by
  `supabase/migrations/20261216145000_post_captions_and_descriptions.sql`.
- Official notices and their institution, issue date, and signatory details are
  stored by `supabase/migrations/20261216150000_persistent_campus_notices.sql`.
- Events and public poster images are stored by
  `supabase/migrations/20261216151000_persistent_events_and_posters.sql`.
- Persistent community posts and their existing discussion history are stored
  by `20261216152000_persistent_group_posts.sql` and
  `20261216153000_group_post_discussions.sql`; anonymous/public author
  visibility is defined by `20261216154000_group_post_visibility.sql`.
- Per-post Realtime chat, private chat-image storage, and presence policies are
  configured by `20261216155000_group_post_realtime_chat.sql`.
- Public/anonymous chat message identity and stable per-post anonymous labels
  are defined by `20261216160000_group_post_chat_identity.sql`.
- Campus Explore resources are stored in Supabase by
  `supabase/migrations/20261216200000_persistent_explore_items.sql`.
- Social like/comment counters use atomic increments and are reconciled by
  `supabase/migrations/20261216210000_atomic_social_counts.sql`.
- Notices and events are returned in stable pages of 50 records; pass the
  response's `nextCursor` as the `cursor` query parameter to load older records.
- Server configuration is in `server/src/app.js`. Copy the example files to
  `client/.env` and `server/.env`; Vite and the backend load them respectively.
  Production deployments should inject secrets through the platform's secret
  manager instead of committing `.env` files.
- If deployed behind a reverse proxy, set `TRUSTED_PROXY_ADDRESSES` to the
  proxy's exact source IPs/CIDRs so Express rate limits use the client IP safely.
  Leave it empty when the API is not behind a trusted proxy.
- Public post uploads use Cloudinary. Keep `CLOUDINARY_CLOUD_NAME`,
  `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the backend environment
  only.

## Authentication status

The product policy is open registration and public reading. Supabase
email/password signup and login, ID submission, and restricted staff review
flows are implemented but require the migration and Supabase project settings
to be configured. Content creation requires a trusted Supabase identity with
`roles: ['student', ...]` and database-backed
`studentVerificationStatus: 'verified'`. Likes and profile access require an
authenticated account; notice creation requires `staff` or `admin`. Never
trust a user ID, role, verification status, or display name from request
headers or body.
Post feed requests include the signed-in user's token when available so the
backend can restrict friends-only posts to accepted friends.
Opening or sending messages in a community post chat requires authentication,
but does not require student verification or group membership.
Each message can be sent with the account display name or anonymously; anonymous
senders keep a stable `Participant N` label within that post's chat.
The Supabase project must have private Realtime channels enabled (disable
“Allow public access” in the project's Realtime settings).

## Endpoints

| Method | Endpoint | Purpose | Backend handler | Frontend function |
| --- | --- | --- | --- | --- |
| `GET` | `/posts` | List posts visible to the viewer; signed-in users see accepted-friend posts | `getPosts` | `getPosts` |
| `POST` | `/posts` | Verified ASCOL student; body `{ content, description?, audience, location?, audioLabel? }` with up to five multipart `media` files (25 MB combined); caption and description are each limited to 5000 characters, and either text field or media is required | `createPost` | `createPost(post)` |
| `GET` | `/stories` | List active stories visible to the viewer; friend-only stories require an accepted friendship | `getStories` | `getStories` |
| `POST` | `/stories` | Verified ASCOL student; body `{ content, audience }` with optional multipart `media`; stories expire after 24 hours | `createStory` | `createStory(story)` |
| `DELETE` | `/stories/:id` | Story owner deletes their story and uploaded media | `deleteStory` | `deleteStory(id)` |
| `PATCH` | `/posts/:id` | Author edits caption (`content`), optional separate `description`, audience, location, and audio label; omitted descriptions are preserved for older clients | `updatePost` | `updatePost(id, post)` |
| `DELETE` | `/posts/:id` | Author deletes their post and uploaded media | `deletePost` | `deletePost(id)` |
| `PATCH` | `/posts/:id/like` | Authenticated toggle like; one like per user | `likePost` | `likePost(id)` |
| `GET` | `/posts/:id/comments` | List comments for a post visible to the viewer | `getPostComments` | `getPostComments(id)` |
| `POST` | `/posts/:id/comments` | Authenticated; persist `{ content, parentCommentId? }` comment/reply (up to 2000 characters) | `createPostComment` | `createPostComment(id, content, parentCommentId?)` |
| `PATCH` | `/posts/:id/comments/:commentId/like` | Authenticated toggle comment like | `likePostComment` | `likePostComment(postId, commentId)` |
| `PUT` | `/posts/:id/saved` | Authenticated; set `{ saved, collectionId? }` for this account | `savePost` | `savePost(id, saved, collectionId?)` |
| `GET` | `/saved/collections` | List the signed-in user's saved-post collections | `getSavedCollections` | `getSavedCollections()` |
| `GET` | `/saved/posts` | List visible posts saved by the signed-in user | `getSavedPosts` | `getSavedPosts()` |
| `POST` | `/saved/collections` | Create `{ name }` collection (up to 60 characters) | `createSavedCollection` | `createSavedCollection(name)` |
| `DELETE` | `/saved/collections/:id` | Delete one of the signed-in user's collections | `deleteSavedCollection` | `deleteSavedCollection(id)` |
| `POST` | `/posts/:id/shares` | Share a post with 1–20 accepted friends using `{ recipientIds, message? }` | `sharePostWithFriends` | `sharePostWithFriends(id, recipientIds, message)` |
| `GET` | `/shares` | List visible posts shared with the signed-in user | `getPostShares` | `getPostShares()` |
| `PUT` | `/users/:id/follow` | Set `{ following: true \| false }` for a campus account | `setFollowing` | `setFollowing(userId, following)` |
| `PUT` | `/users/:id/favorite` | Set `{ favorite: true \| false }` for a campus account | `setFavorite` | `setFavorite(userId, favorite)` |
| `POST` | `/posts/:id/not-recommended` | Hide a visible post from this account's feed | `hidePost` | `hidePost(id)` |
| `DELETE` | `/posts/:id/not-recommended` | Undo a post hide for this account | `restoreHiddenPost` | `restoreHiddenPost(id)` |
| `POST` | `/posts/:id/report` | Authenticated report `{ reason, details? }` | `reportPost` | `reportPost(id, report)` |
| `GET` | `/friends` | Authenticated friends and incoming/outgoing requests | `getFriends` | `getFriends` |
| `GET` | `/friends/search?q=...` | Search campus members by display name | `searchFriends` | `searchFriends(query)` |
| `POST` | `/friends/requests` | Send `{ recipientId }` request | `sendFriendRequest` | `sendFriendRequest(recipientId)` |
| `PATCH` | `/friends/requests/:id` | Recipient accepts or declines `{ status }` | `respondToFriendRequest` | `respondToFriendRequest(id, status)` |
| `DELETE` | `/friends/:id` | Remove or withdraw a friend connection/request | `removeFriend` | `removeFriend(id)` |
| `GET` | `/admin/post-reports` | Admin/reviewer queue of open post reports | `getPostReports` | `getPostReports` |
| `PATCH` | `/admin/post-reports/:id` | Admin/reviewer marks `{ status: "reviewed" \| "dismissed" }` | `resolvePostReport` | `resolvePostReport(id, status)` |
| `GET` | `/notices` | Return `{ items, nextCursor }`; optional `cursor` loads the next stable page (50 notices) | `getNotices` | `getNotices({ cursor? })` |
| `POST` | `/notices` | Staff/admin only; body `{ title, content, institutionName?, institutionAddress?, issueDate?, signatoryName?, designation? }`; title/content remain required, metadata is optional for older clients | `createNotice` | `createNotice(notice)` |
| `PATCH` | `/notices/:id` | Staff may edit their own notices; admin may edit any notice; omitted fields retain their current values | `updateNotice` | `updateNotice(id, notice)` |
| `DELETE` | `/notices/:id` | Staff may delete their own notices; admin may delete any notice | `deleteNotice` | `deleteNotice(id)` |
| `GET` | `/events` | Return `{ items, nextCursor }`; optional `cursor` loads the next stable page (50 events) | `getEvents` | `getEvents({ cursor? })` |
| `POST` | `/events` | Verified ASCOL student; JSON `{ title, description?, category?, startsAt? }` or multipart with `image` (JPG/PNG/WebP, max 5 MB); poster-only events need no manual title or description | `createEvent` | `createEvent(event)` |
| `GET` | `/groups` | List predefined groups | `getGroups` | `getGroups` |
| `GET` | `/groups/:slug/posts` | List a group's posts | `getGroupPosts` | `getGroupPosts(slug)` |
| `POST` | `/groups/:slug/posts` | Verified ASCOL student; body `{ content }` | `createGroupPost` | `createGroupPost(slug, post)` |
| `GET` | `/groups/:slug/posts/:postId/comments` | List discussion comments for a community post | `getGroupPostComments` | `getGroupPostComments(slug, postId)` |
| `POST` | `/groups/:slug/posts/:postId/comments` | Verified ASCOL student; add a comment to a community post | `createGroupPostComment` | `createGroupPostComment(slug, postId, comment)` |
| `GET` | `/groups/:slug/posts/:postId/chat/messages` | Authenticated; fetch up to 200 persisted chat messages, public display names or anonymous participant labels, and signed private image URLs | `getGroupPostChatMessages` | `getGroupPostChatMessages(slug, postId)` |
| `POST` | `/groups/:slug/posts/:postId/chat/messages` | Authenticated; persist `{ content?, isAnonymous }` and/or one JPG/PNG/WebP image (max 5 MB); anonymous senders receive stable per-post participant numbers | `createGroupPostChatMessage` | `createGroupPostChatMessage(slug, postId, message)` |
| `GET` | `/groups/:slug/posts/:postId/chat/messages/:messageId/image` | Authenticated; issue a one-hour URL for an image attached to that post's chat | `getGroupPostChatMessageImage` | `getGroupPostChatMessageImage(slug, postId, messageId)` |
| `GET` | `/explore` | List up to 1000 persisted campus resources | `getExploreItems` | `getExploreItems` |
| `POST` | `/explore` | Verified ASCOL student; body `{ title, description }` | `createExploreItem` | `createExploreItem(item)` |
| `GET` | `/profile` | Authenticated current Supabase profile, posts, connection counts, and display roles (`admin`, `staff`, `student`; reviewer role omitted) | `getProfile` | `getProfile` |
| `GET` | `/users/:id/profile` | Authenticated public profile and only posts visible to the requesting account | `getPublicProfile` | `getPublicProfile(id)` |
| `GET` | `/profile/connections?type=followers` or `?type=following` | List the signed-in user's real follower or following accounts | `getProfileConnections` | `getProfileConnections(type)` |
| `PUT` | `/profile` | Authenticated own-profile update; JSON `{ bio?, username? }` or multipart fields plus optional `avatar` (JPG/PNG/WebP, max 5 MB), validated and uploaded by the API | `updateProfile` | `updateProfile(profile)` |
| `POST` | `/verification/submissions` | Authenticated multipart `studentId` image (JPG/PNG/WebP, max 5 MB); server verifies bytes and stores privately | `submitStudentId` | `submitStudentVerification(file)` |
| `GET` | `/verification/submissions` | `verification_reviewer`/admin; pending student IDs with audited 60-second previews | `getPendingSubmissions` | `getVerificationSubmissions` |
| `PATCH` | `/verification/submissions/:id` | Reviewer decision `{ decision: "verified" \| "rejected" }` | `reviewSubmission` | `reviewVerificationSubmission(id, decision)` |

The group definitions are in `server/src/data/prebuiltGroups.js`. Confession
posts omit author identity from public API responses while the account
attribution is retained privately. Student ID images are stored in a private
Supabase Storage bucket; only the reviewer endpoint can issue a short-lived
preview URL, and preview/review actions are written to the audit table.
Confession is anonymous to peers, not to the platform.

## Page-to-endpoint mapping

- `client/src/pages/HomePage.jsx`: campus posts (`GET`, `POST`, `PATCH`)
- `client/src/pages/HomePage.jsx`: independent stories (`GET`, `POST`, `DELETE`)
- `client/src/pages/HomePage.jsx`: carousel media, comments/replies, collections, shares, follows, favorites, and feed preferences
- `client/src/components/FriendsPanel.jsx`: friend search and requests, opened from the home feed
- `client/src/pages/ExplorePage.jsx`: campus resources (`GET`, `POST`)
- `client/src/pages/NoticePage.jsx`: official notices (`GET`, `POST`)
- `client/src/pages/EventsPage.jsx`: events (`GET`, `POST`)
- `client/src/pages/GroupsPage.jsx`: groups and posts; `/groups/:slug/posts/:postId/chat`
  opens the dedicated per-post Realtime chat page (`GET`, `POST`)
- `client/src/pages/ProfilePage.jsx`: profile, saved posts, connections, and active stories (`GET`)
- `client/src/pages/PublicProfilePage.jsx`: public profile details and viewer-visible posts (`GET`)
- `client/src/pages/LoginPage.jsx`: Supabase Auth sign-up/sign-in
- `client/src/pages/StudentVerificationPage.jsx`: private student ID submission
- `client/src/pages/VerificationReviewPage.jsx`: restricted staff review queue
- `client/src/pages/PostReportReviewPage.jsx`: restricted post-report queue

## Storage limitation

Supabase stores authentication, profiles, roles, friend connections, post
reports, posts, carousel media, comment likes/replies, saved collections, post
shares, follows/favorites, stories, post likes, comments, saved posts, notices,
events, Explore resources, and per-account feed hides after the corresponding
migrations are applied. Stories are separate from posts and expire after 24 hours.
Group posts and
their chat history persist after the corresponding
migrations are applied. Public media for
`everyone` posts and stories is uploaded to Cloudinary and its permanent URL is
stored in the corresponding database row; friends-only media remains in private
Supabase Storage and is served with short-lived signed URLs after the API checks
the audience. Cloudinary's free plan has monthly credit limits. Apply the
required migrations and configure Cloudinary before enabling public media
uploads. See `DATABASE_CONFIGURATION.md` for setup and remaining work.
