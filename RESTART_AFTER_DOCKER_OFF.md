# Steps to Continue After Docker Engine is Stopped

## While Docker is Off - Free Up Disk Space

Since Docker is currently stopped, this is a good time to free up disk space:

### 1. Clean Up Your System

```bash
# Check current disk usage
df -h /

# Empty Trash (frees significant space often)
# Do this manually from Finder

# Find large files/directories
sudo du -h / | sort -rh | head -20

# Clear browser caches manually:
# - Chrome: Settings > Privacy > Clear browsing data
# - Safari: Safari > Clear History

# Check for large node_modules (outside Docker)
find ~ -name "node_modules" -type d -prune -exec du -sh {} \; | sort -rh | head -10

# Check Docker's disk image size (will be accessible when Docker restarts)
# Docker Desktop > Settings > Resources > Advanced > Disk image size
```

### 2. Clean Up Docker Data (After Restarting Docker)

Once Docker is restarted and you have some free space:

```bash
# Clean all unused Docker resources
docker system prune -af --volumes

# Clean build cache
docker builder prune -af

# Check Docker disk usage
docker system df
```

## After Freeing Space and Restarting Docker

### Step 1: Restart Docker Desktop

1. Open Docker Desktop
2. Wait for it to fully start (green indicator)

### Step 2: Verify Docker is Running

```bash
docker ps
# Should show running containers (backend and mysql if they were running before)
```

### Step 3: Start Development Environment

Once Docker is running and you have at least 5GB free disk space:

```bash
cd /Users/mahmood/Projects/elevator-ecommerce

# Use the startup script
./start-dev-env.sh
```

Or manually:

```bash
# Check current containers
docker compose -f docker-compose.dev.yml ps

# Build images (may take 10-15 minutes first time)
docker compose -f docker-compose.dev.yml build

# Start all services
docker compose -f docker-compose.dev.yml up -d

# Check status
docker compose -f docker-compose.dev.yml ps
```

### Step 4: Verify All Services

```bash
# Check all containers are running
docker compose -f docker-compose.dev.yml ps

# Should show:
# ✅ elevator-backend-dev (Up)
# ✅ elevator-mysql-dev (Up, healthy)
# ✅ elevator-client-dev (Up)
# ✅ elevator-trader-dev (Up)
# ✅ elevator-admin-dev (Up)
# ✅ elevator-landing-dev (Up)

# View logs if any service fails
docker compose -f docker-compose.dev.yml logs [service-name]
```

## Quick Commands Reference

```bash
# Start all services
docker compose -f docker-compose.dev.yml up -d

# Stop all services
docker compose -f docker-compose.dev.yml down

# View logs
docker compose -f docker-compose.dev.yml logs -f [service-name]

# Rebuild a specific service
docker compose -f docker-compose.dev.yml build [service-name]
docker compose -f docker-compose.dev.yml up -d [service-name]

# Check service status
docker compose -f docker-compose.dev.yml ps
```

## Services URLs (Once Running)

- Backend API: http://localhost:4422
- Frontend Client: http://localhost:3001
- Frontend Trader: http://localhost:3002
- Frontend Admin: http://localhost:3003
- Frontend Landing: http://localhost:3000
- MySQL: localhost:3306

## Important Notes

1. **Always use `docker-compose.dev.yml`** explicitly for development
2. **Ensure at least 5-10GB free disk space** before building
3. **First build takes 10-15 minutes** - subsequent builds are faster
4. The backend fixes for the returns endpoint are already in place and will work once services are running

