# Amrit Campus: Product Overview

## Purpose

Amrit Campus is a college-centered social platform where students can discover
one another's talents, share creative work, learn from peers, and participate
in campus life. It brings students with different interests and skills into one
community rather than limiting the platform to announcements.

Students may share or discover work in areas such as short-form video,
photography, teaching, coding, drawing, design, stories, blogs, and poetry.

## Main areas

- **Home:** A social feed for student-created posts and talent. Students can
  publish text, photo, or video updates and engage with campus content.
- **Explore:** Discover students, posts, and skills across the campus. Search
  and filtering by skill or interest should make it easy to find collaborators.
- **Notice:** Official college announcements only, such as holidays,
  vacations, schedules, and formal administrative notices. Publishing should
  be restricted to authorized college staff.
- **Events:** Campus events and external opportunities, including hackathons,
  programs, sports, competitions, and other activities. Listings should
  include useful dates, organizers, location, and participation details.
- **Groups:** Interest-based student communities for conversation and
  collaboration. Start with these prebuilt groups:
  - **General** — campus-wide conversation.
  - **Discussion** — questions, ideas, and academic conversation.
  - **Confession** — posts displayed anonymously.
  - **Coding & Technology**
  - **Art & Design**
  - **Writing & Poetry**
  - **Teaching & Learning**
  - **Music & Performance**
  - **Photography & Video**
  - **Sports & Fitness**
  - **Opportunities**
- **Profile:** A student's chosen profile details and talents.

## Product principles

1. Make student talent and peer discovery the main experience.
2. Keep official notices distinct from student posts and clearly identify
   authorized notice publishers.
3. Keep the mobile experience quick to browse and post; support a desktop
   layout as well.
4. Allow anyone to create an account and read public campus content; require
   identity verification as an ASCOL student before allowing content creation.
5. Collect only profile information needed for campus participation.
6. Never expose a confession author's identity in group feeds, API responses,
   logs, or analytics. Confession is anonymous to other students, not to the
   platform, because student identity verification is retained for
   accountability.
7. Keep student ID images private and linked to their accounts. Restrict
   viewing to specifically authorized verification/moderation staff, record
   access, and never expose the image or its storage location in public API
   responses. Account-closure and legal retention limits still need a policy.
8. Add reporting, moderation, and clear community guidelines before opening
   posting to the full student body.

## Current implementation boundary

The client has routes and API integration for the main areas, and Groups now
uses predefined group metadata served by the backend. Supabase Auth and
Student-card submission/review flows are implemented with fail-closed
authorization, but require project configuration and the initial migration.
Photo and video posts use public Supabase Storage because feed posts are
public; student ID images remain private. Campus post records remain in memory.
Do not treat the current application as persistent or production-ready until
content repositories and operations are migrated to PostgreSQL.
