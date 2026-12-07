# Deployment Guide

The frontend and API are configured to deploy together on Vercel. Local development continues to use Vite, Express, and SQLite.

## Local Setup

### Frontend

```bash
npm install
npm run dev
```

The Vite dev server runs on `http://localhost:5173` and proxies `/api` requests to the local backend.

### Backend

```bash
cd backend
npm install
npm run migrate
npm run seed
npm run dev
```

The backend runs on `http://localhost:5000`.

## Environment Variables

Frontend optional variables:

```bash
VITE_API_BASE_URL=http://localhost:5000/api
VITE_WS_URL=ws://localhost:5000
```

Backend optional variables:

```bash
PORT=5000
DB_PATH=./junto.db
FRONTEND_URL=http://localhost:5173
```

## Vercel Deployment

1. Import the repository into Vercel with the repository root as the project root.
2. Connect a PostgreSQL database through the Vercel Marketplace and expose its connection string as `POSTGRES_URL`, `DATABASE_URL_POOLED`, or `DATABASE_URL`. Vercel Functions cannot persist a SQLite database file.
3. Connect the public Vercel Blob store; Vercel OIDC provides short-lived credentials to the function.
4. Configure the backend secrets in Vercel Project Settings, including `JWT_SECRET`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, and the ZeptoMail variables used for email OTP.
5. Configure `VITE_GOOGLE_CLIENT_ID` in the same project and redeploy the frontend.
6. Remove any old `VITE_API_BASE_URL` value that points to Railway. Leave `VITE_WS_URL` unset to use the Vercel endpoint at `/api/ws`; set it only if you intentionally override the socket URL.
7. Deploy and verify `https://YOUR-DOMAIN/api/health` after the Postgres schema is initialized.

Do not cut over production traffic until the Postgres schema has been migrated and verified against this app's current controllers. Export and import the existing database and upload files first if existing accounts, events, or media must be retained. Vercel Functions have no durable local filesystem, and a Vercel deployment cannot read the existing local SQLite file.

The API function serves the Express API and WebSocket endpoint at `/api/ws`. Because Vercel's plain API-function file routes match a single path segment, the deployment rewrites deeper `/api/*` requests into that function and restores the original Express path. Vercel closes WebSocket connections when a function reaches its maximum duration, so clients reconnect and continue polling the API as a fallback. WebSocket broadcasts are scoped to the function instance; polling remains the reliable cross-instance sync path without adding a separate pub/sub service. The app broadcasts refresh signals only; clients fetch private message, conversation, safety, and moderation details through the authenticated API. Scheduled work runs through the protected `/api/cron/jobs` Vercel Cron route. This repository is set to a daily schedule for the current Hobby plan; event reminders and cleanup can be delayed until that run. Restore `*/5 * * * *` after moving to a Vercel plan that supports sub-daily cron schedules.

Vercel API media uploads are limited to 3 MB so base64 JSON uploads fit under the Function request-body limit. Profile videos above 3 MB must be reduced before upload.

## Admin Logs

The admin System Status page shows:

- API health
- WebSocket health
- Notification delivery status
- Local crash/error logs
- Admin activity log

## Notes

- SQLite is the default local database.
- Crash reports are stored in the browser's local storage unless you configure an external crash endpoint.
- For production, deploy the frontend and API to Vercel and use a durable PostgreSQL database.
