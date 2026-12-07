# Deploying the API on Vercel

The repository routes `/api/*` to a Vercel Function in `api/[...path].js`; no separate backend host is required.

Follow the Vercel Deployment section in [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md) to connect Postgres and Blob Storage and configure the required environment variables.

Do not cut over production traffic until the Postgres schema, production data, and existing uploads have been migrated and verified. Vercel Functions do not provide persistent SQLite storage or a local uploads volume. The catch-all API function also serves WebSockets at `/api/ws`; clients reconnect and retain API polling as a fallback.
