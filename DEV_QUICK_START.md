# 🚀 Quick Start: Local Development with Hot Reload

This guide will help you set up a fast local development environment with Docker and hot reload.

## Prerequisites

- Docker Desktop installed and running
- Git

## Quick Start

### 1. Clone and Setup

```bash
# Navigate to project directory
cd elevator-ecommerce

# Copy environment variables (if not already done)
cp .env.example .env
# Edit .env with your values if needed
```

### 2. Start Development Environment

```bash
# Start all services with hot reload
./start-dev-env.sh

# Or with logs visible
./start-dev-env.sh --logs

# Or rebuild everything from scratch
./start-dev-env.sh --rebuild
```

### 3. Access Your Services

Once started, access your services at:

- **Backend API**: http://localhost:4422
- **Frontend Client**: http://localhost:3001
- **Frontend Trader**: http://localhost:3002
- **Frontend Admin**: http://localhost:3003
- **Frontend Landing**: http://localhost:3000
- **MySQL**: localhost:3306

## How Hot Reload Works

### Backend (NestJS)
- ✅ Changes in `backend/src/` automatically restart the server
- ✅ Changes in `backend/prisma/` trigger Prisma regeneration
- ⚡ No rebuild needed - changes appear in seconds

### Frontend (Next.js)
- ✅ Changes in any frontend code automatically reload in browser
- ✅ Fast Refresh enabled - React state preserved when possible
- ⚡ No rebuild needed - changes appear instantly

## Development Workflow

### Making Changes

1. **Edit your code** in your favorite editor
2. **Save the file**
3. **See changes immediately** - no manual restart needed!

### Viewing Logs

```bash
# All services
docker compose -f docker-compose.dev.yml logs -f

# Specific service
docker compose -f docker-compose.dev.yml logs -f backend
docker compose -f docker-compose.dev.yml logs -f frontend-client
```

### Restarting Services

```bash
# Restart all services
docker compose -f docker-compose.dev.yml restart

# Restart specific service
docker compose -f docker-compose.dev.yml restart backend
```

### Stopping Services

```bash
# Stop all services
docker compose -f docker-compose.dev.yml down

# Stop and remove volumes (clean slate)
docker compose -f docker-compose.dev.yml down -v
```

## Troubleshooting

### Changes Not Appearing?

1. **Check if services are running**:
   ```bash
   docker compose -f docker-compose.dev.yml ps
   ```

2. **Check logs for errors**:
   ```bash
   docker compose -f docker-compose.dev.yml logs [service-name]
   ```

3. **Restart the specific service**:
   ```bash
   docker compose -f docker-compose.dev.yml restart [service-name]
   ```

### Port Already in Use?

If you get port conflicts:

1. **Check what's using the port**:
   ```bash
   lsof -i :4422  # Backend
   lsof -i :3000  # Landing
   lsof -i :3001  # Client
   ```

2. **Stop conflicting services** or modify ports in `docker-compose.dev.yml`

### Database Issues?

1. **Reset database**:
   ```bash
   docker compose -f docker-compose.dev.yml down -v
   docker compose -f docker-compose.dev.yml up -d mysql
   # Wait for MySQL to be ready, then run migrations
   docker compose -f docker-compose.dev.yml exec backend npm run prisma:migrate
   ```

### Slow Hot Reload?

1. **Check Docker Desktop resources** - ensure enough CPU/Memory allocated
2. **Use delegated volumes** (already configured) for better performance
3. **On macOS/Windows**: Ensure file sharing is enabled for the project directory

## Production vs Development

| Feature | Development (Local) | Production (VPS) |
|---------|---------------------|------------------|
| Hot Reload | ✅ Yes | ❌ No |
| Build Time | ⚡ Instant | 🐌 Full build |
| Source Maps | ✅ Full | ⚠️ Limited |
| Performance | ⚠️ Slower | ✅ Optimized |
| Debugging | ✅ Easy | ⚠️ Harder |

## Best Practices

1. **Always use dev mode locally** - Never deploy to production just to test changes
2. **Test migrations locally first** - Run `prisma migrate dev` before pushing
3. **Keep .env.local separate** - Don't commit sensitive keys
4. **Use Git branches** - Work on feature branches, merge to master for production deploy

## Next Steps

- Make your changes locally
- Test thoroughly in dev environment
- Commit and push to trigger production deploy via GitHub Actions
- Production will automatically deploy on `master` branch push

## Need Help?

- Check logs: `docker compose -f docker-compose.dev.yml logs -f`
- Restart services: `docker compose -f docker-compose.dev.yml restart`
- Full reset: `./start-dev-env.sh --rebuild`

