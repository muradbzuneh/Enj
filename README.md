<p align="center">
  <img src="https://img.shields.io/badge/ENJ-Social%20Platform-FF3366?style=for-the-badge&logo=react&logoColor=white" alt="ENJ Badge" />
</p>

<h1 align="center">ENJ</h1>

<p align="center">
  A modern, full-stack social media platform built for creators and communities.<br/>
  Post. Share. Connect.
</p>

<p align="center">
  <a href="#-features">Features</a> &bull;
  <a href="#-tech-stack">Tech Stack</a> &bull;
  <a href="#-getting-started">Getting Started</a> &bull;
  <a href="#-deployment">Deployment</a> &bull;
  <a href="#-project-structure">Structure</a> &bull;
  <a href="#-roadmap">Roadmap</a>
</p>

---

## Highlights

- **Feed** — Personalized "For You" (everything on the platform) and "Following" (people you follow) tabs with infinite scroll
- **Reels** — TikTok-style vertical feed with real media only, follow button, sound toggle, swipe/keyboard/double-tap navigation
- **Stories** — 24-hour ephemeral stories with reactions, view counts, and auto-advance
- **Messaging** — Real-time direct messaging with typing indicators, delivery/read receipts and online presence
- **Explore** — Media-first trending grid with engagement counters, "Creators to follow", hashtag discovery
- **Follow & engage** — Follow button next to every author (feed, reels, explore, profile), like, comment, bookmark, share
- **Profiles** — Media grid of the user's posts, follower/following counts, story highlights
- **Bookmarks** — Save posts and access them later
- **Notifications** — Live badge: likes, comments, follows and messages arrive instantly
- **Presence** — Who is online right now, last seen, live connection status
- **Live feed** — Optional "new posts" banner when someone you follow publishes
- **Dark Mode** — Class-based light/dark/system theme with a header toggle
- **Responsive** — Works seamlessly on mobile, tablet, and desktop

### Real-time (Socket.IO)

The API and the websocket share a single port (`/socket.io` on the API host).

| Feature | How it works |
|---------|--------------|
| Messages | `message:send` / `message:new` - both participants receive them live, in every open tab |
| Typing indicator | `message:typing` - broadcast to the other participant, expires after 4s |
| Delivery / read receipts | `message:delivered`, `message:read` - the sender sees sent → delivered → read |
| Notifications | `notification:new` - the bell badge and a toast update immediately |
| Presence | `presence:update` - online/offline plus a persisted `lastSeenAt` |
| Live feed | `post:new` - followers get a "new posts" banner instead of the feed changing silently |

**Authentication:** the socket handshake carries the BetterAuth session token
(the session cookie is not attached to a cross-origin websocket handshake).
The websocket URL is discovered at runtime from `GET /api/health`, so it
always points at the right API host.

> A websocket upgrade cannot be proxied through the Vercel rewrite, so the
> browser connects to the API host directly. The REST API stays same-origin
> through the proxy, which keeps the session cookie first-party.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4 |
| Backend | Express 5, TypeScript, Node.js 22 |
| Database | PostgreSQL (Neon, pooled) via Prisma ORM |
| Auth | BetterAuth (email/password, cookie sessions) |
| Real-time | Socket.IO |
| File Upload | Multer + Cloudflare R2 (S3 compatible, presigned direct uploads; local disk fallback) |
| Deployment | Heroku (API) + Vercel (Frontend) |
| Containerization | Docker + Docker Compose (API only) |

---

## Database: Docker Postgres vs Neon

**Short answer: use Neon for the database, and use Docker only to run the API
container.** You can already do this today - `docker compose up api` starts the
API in a container and connects it to the Neon database from
`apps/api/.env`.

| | Docker Postgres | Neon (recommended) |
|---|---|---|
| Setup | install + run a container | create a project, copy the URL |
| Production parity | none - prod is Neon | exact same database |
| Backups / PITR | you do it yourself | included |
| Branching for features | none | instant copy of the schema + data |
| Connection pooling | you configure it | built in (pooled endpoint) |
| Works offline | yes | no |
| Load testing | easier - no network limits | limited by the plan |

### The recommended setup

```
apps/api/.env   ->  DATABASE_URL=postgresql://...neon.tech/...   (Neon pooled)
docker compose  ->  runs the API in a container against that Neon database
```

```bash
# API in Docker, database in Neon (uses apps/api/.env)
docker compose up api --build
```

### The fully local alternative

If you need to work without a network (offline, or a heavy load test):

```bash
# starts the bundled Postgres too
docker compose --profile local up --build
```

For that to work, point `DATABASE_URL` at the bundled database:

```
DATABASE_URL=postgresql://enj_user:enj_password@db:5432/enj_db
```

### Neon branches (recommended for feature work)

Neon can clone the database in a second, which means every feature branch gets
its own database and its own migrations:

```bash
neon branches create --name feature/my-branch
# copy the branch URL into apps/api/.env, run the migrations, work freely
neon branches promote feature/my-branch   # when the feature ships
```

This is the main reason to stay on Neon instead of a local Postgres - it
removes the "did the migration work?" question entirely.

> **Note:** use the *pooled* connection string for the app and the *direct*
> one for migrations. Prisma's `migrate deploy` needs a direct connection
> because advisory locks do not work through a transaction pooler. In the
> `DATABASE_URL` you use for the app, keep `?sslmode=require` and, if Neon
> gives you a `-pooler` host, run the migrations with the direct URL.

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 22+
- [Docker](https://www.docker.com/) (optional - only to run the API in a container)
- A Neon project (or a local Postgres) for the database
- [pnpm](https://pnpm.io/) or npm

### 1. Clone the repository

```bash
git clone https://github.com/muradbzuneh/CodeAlpha_Enj.git
cd CodeAlpha_Enj
```

### 2. Point the app at a database

Create a Neon project and copy the **pooled** connection string into
`apps/api/.env`:

```
DATABASE_URL=postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=require
```

Prefer to stay local? Start the bundled Postgres instead:

```bash
docker compose --profile local up -d db
```

It listens on `localhost:5432` with **enj_user** / **enj_password** / **enj_db**.

### 3. Set up the backend

```bash
cd apps/api
cp .env.example .env
npm install
npx prisma migrate deploy
npx prisma generate
npm run dev
```

API runs at `http://localhost:4001`.

### 4. Set up the frontend

```bash
cd ../web
npm install
npm run dev
```

Frontend runs at `http://localhost:3000`.

> **Same-origin API:** the Vite dev server proxies `/api` and `/uploads` to
> `http://localhost:4001` (see `apps/web/vite.config.ts`), exactly like Vercel
> does in production. The frontend therefore always talks to the API on its
> own origin, which keeps the session cookie first-party. `VITE_API_URL` is
> optional and only needed if you want to bypass the proxy.

---

## Environment Variables

### Backend (`apps/api/.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://enj_user:enj_password@localhost:5432/enj_db` |
| `FRONTEND_URL` | Allowed CORS origin | `http://localhost:3000` |
| `BETTER_AUTH_URL` | Backend base URL | `http://localhost:4001` |
| `BETTER_AUTH_SECRET` | Auth session secret | `fallback-secret-change-me` |
| `PORT` | Server port | `4001` |

### Frontend (`apps/web/.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | Optional. Direct API base URL. Leave unset to use the same-origin proxy (recommended) | _(unset)_ |

---

## Deployment

### Heroku (Backend)

The repo root acts as the Heroku app root. A `Procfile` defines the three
lifecycle phases and the root `package.json` delegates to the `api` workspace.

```txt
# Procfile
build: npm run build --workspace=api
release: npm run release
web: npm run start --workspace=api
```

**1. Create the app and attach a database**

```bash
heroku create enj
heroku addons:create heroku-postgresql:essential-0   # or use Neon/Supabase
```

**2. Set the config vars** (Settings -> Reveal Config Vars, or `heroku config:set`)

| Variable | Value | Notes |
|----------|-------|-------|
| `DATABASE_URL` | your Postgres connection string | Required |
| `BETTER_AUTH_SECRET` | a long random string | `openssl rand -base64 48` |
| `BETTER_AUTH_URL` | `https://<app>.herokuapp.com` | Must be the public API URL |
| `FRONTEND_URL` | `http://localhost:3000,https://<frontend>` | Comma separated list of trusted origins |

> **Cross-site cookies:** the frontend and the API are on different sites, so the
> session cookie is issued as `SameSite=None; Secure`. This is automatic when
> `BETTER_AUTH_URL` is an `https://` URL - do not override the cookie attributes
> or every authenticated request will return `401`.

### 3. Seed demo content (optional but recommended)

A fresh database looks empty - no media, no creators, nothing to explore. The
seed script creates a realistic community: creators with handles and avatars,
posts with real images and videos, a follow graph, likes, comments and stories.

```bash
cd apps/api
npm run db:seed
```

It is idempotent - running it again only adds what is missing.

> **Note:** run it locally against the same `DATABASE_URL` the API uses. The
> script needs `tsx` (a dev dependency), so it is not part of the Heroku
> release phase.

**4. Durable media storage (Cloudflare R2)**

Heroku's filesystem is ephemeral - uploaded images and videos are wiped on
every dyno restart. Media is therefore stored in Cloudflare R2 through its S3
compatible API. Set these config vars:

| Variable | Notes |
|----------|-------|
| `CLOUDFLARE_ACCOUNT_ID` | Dashboard → R2 → account id (32 characters) |
| `R2_BUCKET_NAME` | Bucket name, e.g. `enj-media` |
| `R2_ACCESS_KEY_ID` | R2 API token → Access Key ID |
| `R2_SECRET_ACCESS_KEY` | R2 API token → Secret Access Key |
| `R2_PUBLIC_URL` | `https://pub-xxxx.r2.dev` or a custom domain, no trailing slash |
| `R2_ENDPOINT` | Optional, defaults to `https://<account>.r2.cloudflarestorage.com` |

The API token needs **Object Read & Write** on the bucket. Enable public access
for the bucket (or attach a custom domain) so `R2_PUBLIC_URL` resolves, and add
a CORS policy that allows the frontend origin:

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://code-alpha-enj-web.vercel.app"
    ],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

If the deployed origin is missing from this policy, uploads still succeed via
the API fallback - the file simply travels through the API instead of going
straight to the bucket. Add every preview domain you use (or `https://*.vercel.app`)
if you want direct uploads from preview deployments too.

Uploads take the fast path: the browser asks `POST /api/upload/presign` for a
short lived URL, PUTs the file straight to R2, then confirms with
`POST /api/upload/complete` (which verifies the object and records it in
`media_asset`). If direct upload is unavailable - storage not configured, CORS
not set up, offline - the client automatically falls back to the multipart
`POST /api/upload` route, which streams through the API to the same bucket.

Deleting a post/story or replacing its media also deletes the object from R2
(`media_asset` keeps the object key for exactly this reason). Without R2
credentials the API falls back to the local `uploads/` folder, which is fine
for development.

S3 compatible providers (AWS S3, Supabase, Backblaze, MinIO) still work via the
`S3_*` variables; the `R2_*` names take precedence.


**5. Deploy**

```bash
git push heroku main
```

Migrations are applied automatically in the release phase
(`apps/api/scripts/release.mjs`, which retries on pooler advisory-lock
timeouts). Verify with:

```bash
curl https://<app>.herokuapp.com/api/health
```

> **Note:** set the `R2_*` config vars before deploying. Without them uploads
> land on the ephemeral dyno filesystem and disappear on the next restart.

### Vercel (Frontend)

1. Import your GitHub repo on [vercel.com](https://vercel.com)
2. Set the root directory to `apps/web`
3. Add environment variable (**all** environments - Production, Preview, Development):
   ```
   VITE_API_URL = https://<app>.herokuapp.com
   ```
   > **Important:** Vercel inlines `VITE_API_URL` at build time. If it is left
   > empty or points at a deleted deployment, the app will call the wrong host.
   > The client probes `/api/health` on boot and falls back to the known
   > production API if the configured host does not answer - but you should
   > still keep the variable correct.
4. Deploy, then add the Vercel URL to the backend's `FRONTEND_URL` config var
   so BetterAuth trusts the origin:
   ```bash
   heroku config:set FRONTEND_URL=http://localhost:3000,https://your-app.vercel.app
   ```

> **Note:** Vercel deploys the `main` branch. Push your fixes to `main` (or open
> a PR into `main`) - a fix on another branch will not reach production.

---

## Project Structure

```
CodeAlpha_Enj/
├── apps/
│   ├── api/                        # Express backend
│   │   ├── src/
│   │   │   ├── controllers/        # Route handlers
│   │   │   ├── middleware/          # Auth, validation, error handling
│   │   │   ├── routes/             # Express route definitions
│   │   │   ├── schemas/            # Zod validation schemas
│   │   │   ├── lib/                # Prisma client, auth config, session
│   │   │   ├── services/           # Business logic
│   │   │   ├── app.ts              # Express app setup
│   │   │   └── server.ts           # HTTP server entry
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # Database schema
│   │   │   └── migrations/         # Migration history
│   │   ├── uploads/                # Uploaded media files
│   │   ├── Dockerfile              # Production build
│   │   └── railway.json            # Railway config
│   │
│   └── web/                        # React frontend
│       ├── src/
│       │   ├── components/         # Reusable UI components
│       │   │   ├── post/           # PostCard, PostComposer, PostDetailModal
│       │   │   ├── story/          # StoryBar, StoryViewerModal, CreateStoryModal
│       │   │   ├── profile/        # ProfileHeader, FollowButton
│       │   │   ├── comment/        # CommentSection, CommentItem
│       │   │   ├── layout/         # Header, SidebarNav, MainLayout
│       │   │   ├── explore/        # TrendingGrid, SuggestedUsersRow, HashtagCloud
│       │   │   └── ui/             # Avatar, Button, Input, Preloader, Skeleton
│       │   ├── pages/              # Route-level components
│       │   ├── services/           # API client functions
│       │   ├── context/            # Auth, Theme, Toast providers
│       │   ├── lib/                # Utilities (upload, resolveMediaUrl, api client)
│       │   ├── hooks/              # Custom React hooks
│       │   └── types/              # TypeScript type definitions
│       ├── vercel.json             # Vercel config
│       └── vite.config.ts          # Vite config
│
├── docker-compose.yml              # Local development (API + PostgreSQL)
└── README.md
```

---

## API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/sign-up/email` | Register new account |
| POST | `/api/auth/sign-in/email` | Sign in |
| POST | `/api/auth/sign-out` | Sign out |
| GET | `/api/me` | Get current user |

### Posts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/feed` | Personalized feed |
| POST | `/api/posts` | Create post |
| PATCH | `/api/posts/:id` | Update post |
| DELETE | `/api/posts/:id` | Delete post |
| POST | `/api/posts/:id/like` | Like post |
| DELETE | `/api/posts/:id/like` | Unlike post |
| POST | `/api/posts/:id/bookmark` | Toggle bookmark |

### Users & Profile
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/user/:id` | Get profile |
| PATCH | `/api/profile` | Update own profile |
| POST | `/api/user/:id/follow` | Follow user |
| DELETE | `/api/user/:id/follow` | Unfollow user |
| GET | `/api/user/:id/followers` | Get followers |
| GET | `/api/user/:id/following` | Get following |

### Stories
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/stories` | Get stories feed |
| POST | `/api/stories` | Create story |
| DELETE | `/api/stories/:id` | Delete story |
| POST | `/api/stories/:id/view` | Mark story viewed |
| POST | `/api/stories/:id/react` | React to story |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/conversations` | List conversations |
| POST | `/api/conversations` | Start conversation |
| GET | `/api/conversations/:id/messages` | Get messages |
| POST | `/api/conversations/:id/messages` | Send message |

### Explore & Search
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/search/users?q=` | Search users |
| GET | `/api/search/hashtag?q=` | Search by hashtag |
| GET | `/api/explore` | Explore/trending content |
| GET | `/api/suggestions` | Suggested users |

### Notifications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/notifications` | List notifications |
| PATCH | `/api/notifications/:id/read` | Mark as read |
| PATCH | `/api/notifications/read-all` | Mark all as read |

### Upload
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/upload/config` | Storage mode and limits (public) |
| POST | `/api/upload/presign` | Presigned R2 URL for a direct browser upload |
| POST | `/api/upload/complete` | Verify the direct upload and record it |
| POST | `/api/upload` | Upload file (multipart fallback) |

---

## Database Schema (Key Models)

```
User ──┬── Post ──── Like
       │        ├─── Comment
       │        ├─── Bookmark
       │        └─── PostHashtag
       ├── Story ──── StoryView
       │          └─── StoryReaction
       ├── Follow
       ├── Notification
       ├── Conversation ──── Message
       │                 └─── ConversationParticipant
       └── Session / Account / Verification
```

---

## Roadmap

### Phase 1 — Core (Current)
- [x] Auth (sign-up, sign-in, sessions)
- [x] User profiles & settings
- [x] Posts with media upload
- [x] Like, comment, bookmark
- [x] Follow / unfollow
- [x] Stories with reactions
- [x] Reels (vertical scroll)
- [x] Direct messaging
- [x] Notifications
- [x] Explore / search
- [x] Dark mode
- [x] Responsive design

### Phase 2 — Polish
- [ ] Real-time updates (WebSockets)
- [ ] Push notifications
- [ ] Image optimization & CDN
- [ ] Video transcoding
- [ ] Rate limiting
- [ ] Content moderation
- [ ] Report / block users
- [ ] Two-factor authentication
- [ ] OAuth login (Google, GitHub)

### Phase 3 — Scale
- [ ] AI-powered feed recommendations
- [ ] Live streaming
- [ ] Post scheduling
- [ ] Analytics dashboard
- [ ] Multi-image carousels
- [ ] GIF support
- [ ] Post translations
- [ ] PWA / offline support
- [ ] CI/CD pipeline
- [ ] Load testing

---

## License

This project is private and proprietary.

---

<p align="center">
  Built with care by Murad Bzuneh.
</p>
