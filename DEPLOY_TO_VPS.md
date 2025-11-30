Deployment to VPS (Docker Compose + GitHub Actions)

## Overview

This repo is designed to run with Docker Compose on a Linux VPS. The GitHub Actions workflow `deploy-vps.yml` will SSH to the VPS and run `docker compose up -d --build`.

## Prerequisites (on VPS)

- Ubuntu 20.04+ (or compatible)
- Docker and Docker Compose installed (see `vps-setup.sh` in repo)
- Port 80 and 443 open to the server
- A DNS record pointing your domains to the VPS public IP

## Quick steps

1. On the VPS, run the setup script (interactive):
   sudo bash vps-setup.sh

2. Clone repository to the target directory (example uses `/var/www/elevator-ecommerce`):
   cd /var/www
   sudo git clone <your-repo-url> elevator-ecommerce
   sudo chown -R $USER:$USER elevator-ecommerce

3. Copy `.env.production.example` to `.env.production` and fill values:
   cp .env.production.example .env.production

   # edit .env.production -- set DB and secrets

4. Ensure `nginx/conf.d/elevator.conf` has your domain names and cert paths.

5. Start services:
   docker compose up -d --build

6. (Optional) Run migrations on backend:
   docker compose exec -T backend npm run prisma:migrate:deploy

7. Verify logs:
   docker compose logs -f backend

## GitHub Actions setup

Add these secrets to the repository (Settings → Secrets):

- `VPS_HOST` (IP or hostname of VPS)
- `VPS_USER` (ssh username)
- `VPS_SSH_KEY` (private key for SSH login)
- `VPS_SSH_PORT` (optional, default 22)
- `VPS_DIR` (path to repo on VPS, e.g. `/var/www/elevator-ecommerce`)

The workflow `deploy-vps.yml` will:

- Checkout the repo on CI
- SSH into the VPS
- Pull latest changes, then run `docker compose up -d --build`

## Notes & Troubleshooting

- If you use `docker compose` plugin (v2) the command `docker compose up` is used. If not, you may need `docker-compose` instead.
- For Let's Encrypt certs, run certbot on the VPS and ensure `/etc/letsencrypt` is mounted into the nginx container or referenced by your nginx config.
- If frontends are Next.js, the included Dockerfiles produce production builds. If you prefer the `next start` approach, ensure the Dockerfile builds and serves correctly.

## Security

- Do NOT commit `.env.production` to git.
- Use a dedicated limited SSH key for CI/CD and restrict allowed origins.

If you want, I can:

- Verify `docker-compose.yml` and make adjustments for production-ready volumes/backup policies.
- Add an optional job to the workflow to build/push images to a registry instead of building on VPS.
