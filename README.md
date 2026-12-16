# Amrit Science Campus

A campus community app with a React/Vite client, Express API, and Supabase
authentication, database, and storage.

## Requirements

- Node.js 20.19+ or 22.12+
- A Supabase project for authenticated and database-backed features
- Cloudinary credentials for public post media

## Local development

Install and start the API:

```sh
cd server
npm ci
cp .env.example .env
npm start
```

In another terminal, install and start the client:

```sh
cd client
npm ci
cp .env.example .env
npm run dev
```

Fill in the Supabase and Cloudinary values in `server/.env`. Configure
`client/.env` with the API URL and Supabase public URL/anon key. Never put the
Supabase service-role key or Cloudinary secret in the client environment.

Apply the SQL files in `supabase/migrations/` to a staging Supabase project in
timestamp order before testing database-backed features.

## Checks

```sh
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
```

See [API_ENDPOINTS.md](./API_ENDPOINTS.md) for API details and
[DATABASE_CONFIGURATION.md](./DATABASE_CONFIGURATION.md) for database and
deployment configuration.
