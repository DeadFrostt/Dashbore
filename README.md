# Dashbore

I got bored so I made dashbored. It's a simple dashboard for monitoring and managing your self-hosted services, with a focus on ease of use and quick setup.

## Requirements

- Bun 1.x
- Docker and Docker Compose (optional, for containerized deployment)

## Quick Start

```bash
bun install
bun run dev:all
```

Open http://localhost:3000.

## Development Scripts

```bash
# Backend only (watch mode)
bun run dev

# Frontend only
bun run dev:frontend

# Frontend + backend together
bun run dev:all

# Build frontend and backend
bun run build

# Run production build
bun run start
```

## Environment

Copy and update environment variables as needed:

```bash
cp .env.example .env
```

For Docker/OIDC deployment, the compose file expects these variables:

- `BETTER_AUTH_URL`
- `BETTER_AUTH_SECRET`
- `OIDC_CLIENT_ID`
- `OIDC_CLIENT_SECRET`
- `OIDC_DISCOVERY_URL`

Optional:

- `BACKCLONE_URL` (defaults to `http://localhost:8080`)
- `TAILSCALE_API_KEY` (enables the Tailscale dashboard card)
- `TAILSCALE_TAILNET` (optional tailnet name, defaults to `-`)
- `TAILSCALE_DEVICE_NAME` (optional device name/hostname filter)

## Docker

```bash
docker compose up -d --build
```

Default services:

- `dashboard` on port `3000`
- `agent` on port `3001` (optional local monitoring agent)

## API Overview

Public:

- `GET /api/health`

Authenticated API groups:

- `/api/agents` (agent registry and connectivity)
- `/api/agents/:id/*` (health, metrics, logs, processes, docker data)
- `/api/alerts/*` (rules, history, test trigger)
- `/api/backups/*` (proxy to Backclone)
- `/api/settings` and `/api/settings/smtp/test`
- `/api/gatus`
- `/api/auth/*` (handled by Better Auth)

