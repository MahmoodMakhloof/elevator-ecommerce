# Fix Disk Space Issue Before Starting Dev Environment

## Current Issue
Your disk is 100% full, which is preventing Docker from operating properly. You're seeing errors like:
- "unable to get image: unexpected end of JSON input"
- "EOF" errors from Docker commands

## Step-by-Step Fix

### Step 1: Free Up Disk Space (CRITICAL)

You need at least 5-10GB free for Docker to operate properly. Try these commands in order:

#### Option A: Clean Docker (Recommended First)
```bash
# Clean everything Docker (WARNING: removes all unused containers, images, networks, volumes)
docker system prune -af --volumes

# Clean build cache
docker builder prune -af
```

#### Option B: Manual Cleanup
1. **Empty Trash** - Often frees several GB
2. **Clear Browser Caches** (Chrome, Safari, etc.)
3. **Remove Large Files**:
   ```bash
   # Find large files (top 20)
   sudo du -h / | sort -rh | head -20
   ```
4. **Clear System Logs** (requires admin):
   ```bash
   sudo rm -rf /var/log/*
   ```
5. **Clear Node modules** (if you have node_modules outside Docker):
   ```bash
   find ~ -name "node_modules" -type d -prune -exec du -sh {} \; | sort -rh | head -10
   ```

#### Option C: Check Docker Disk Usage
```bash
# Check Docker disk usage (may not work if disk is too full)
docker system df

# If Docker Desktop is using too much space:
# Go to Docker Desktop > Settings > Resources > Advanced > Disk image size
```

### Step 2: Verify Disk Space
```bash
df -h /
```
You should see at least 5GB free before proceeding.

### Step 3: Clean Up Corrupted Docker Images
```bash
# Remove all Docker images
docker rmi $(docker images -q) 2>/dev/null || true

# Or remove specific corrupted images
docker images | grep elevator-ecommerce
docker rmi <image-id>  # for each corrupted image
```

### Step 4: Start Development Environment

Once you have free space, use the startup script:

```bash
cd /Users/mahmood/Projects/elevator-ecommerce
./start-dev-env.sh
```

Or manually:

```bash
cd /Users/mahmood/Projects/elevator-ecommerce

# Build all images first
docker compose -f docker-compose.dev.yml build

# Start all services
docker compose -f docker-compose.dev.yml up -d

# Check status
docker compose -f docker-compose.dev.yml ps

# View logs
docker compose -f docker-compose.dev.yml logs -f
```

### Step 5: Verify Services Are Running

```bash
# Check all containers
docker compose -f docker-compose.dev.yml ps

# Should show:
# - elevator-backend-dev (Up)
# - elevator-mysql-dev (Up, healthy)
# - elevator-client-dev (Up)
# - elevator-trader-dev (Up)
# - elevator-admin-dev (Up)
# - elevator-landing-dev (Up)
```

## Services and Ports

Once running, services will be available at:
- Backend API: http://localhost:4422
- Frontend Client: http://localhost:3001
- Frontend Trader: http://localhost:3002
- Frontend Admin: http://localhost:3003
- Frontend Landing: http://localhost:3000
- MySQL: localhost:3306

## Troubleshooting

If you still see "unable to get image" errors after freeing space:

```bash
# Remove all containers
docker compose -f docker-compose.dev.yml down

# Remove all images and rebuild
docker compose -f docker-compose.dev.yml build --no-cache

# Start fresh
docker compose -f docker-compose.dev.yml up -d
```

## Important Notes

1. **Always use `docker-compose.dev.yml`** explicitly (not `docker-compose.yml`)
2. The backend and MySQL are likely already running - you just need to start the frontend services
3. If you're still having issues after freeing space, restart Docker Desktop

