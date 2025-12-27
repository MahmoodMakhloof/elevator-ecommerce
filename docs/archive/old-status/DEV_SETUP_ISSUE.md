# Development Environment Setup Issue

## Current Problem
**Disk is 100% full** - Only 105MB free out of 228GB total. This is preventing Docker operations from completing.

## Immediate Actions Needed

### 1. Free Up Disk Space (Critical)

You need to free up disk space before Docker can operate. Here are commands to try:

```bash
# Clean Docker system (WARNING: This will remove all stopped containers, unused networks, and dangling images)
docker system prune -af --volumes

# Remove all unused images
docker image prune -af

# Remove unused build cache
docker builder prune -af

# Check what's taking up space
du -sh ~/Library/Containers/com.docker.docker/Data/vms/0/data/Docker.raw 2>/dev/null
```

### 2. Manual Disk Cleanup Options

If Docker cleanup doesn't free enough space, try:

- Empty Trash
- Clear browser caches
- Remove large files/directories
- Clear system logs: `sudo rm -rf /var/log/*`
- Check for large files: `sudo du -h / | sort -rh | head -20`

### 3. Once Space is Freed

After freeing disk space, start the development environment:

```bash
cd /Users/mahmood/Projects/elevator-ecommerce

# Start all services using the dev compose file
docker compose -f docker-compose.dev.yml up -d

# Check status
docker compose -f docker-compose.dev.yml ps

# View logs if needed
docker compose -f docker-compose.dev.yml logs -f
```

## Current Status

- ✅ Backend container is running (elevator-backend-dev)
- ✅ MySQL container is running (elevator-mysql-dev)
- ❌ Frontend containers cannot start due to disk space
- ❌ Docker build operations are failing

## Important Note

**Always use `docker-compose.dev.yml` explicitly** when running development commands:

```bash
docker compose -f docker-compose.dev.yml up -d
```

Do NOT use just `docker compose up -d` as it will try to use `docker-compose.yml` which requires registry authentication and TAG environment variable.

## Services and Ports

Once all services are running:
- Backend API: http://localhost:4422
- Frontend Client: http://localhost:3001
- Frontend Trader: http://localhost:3002
- Frontend Admin: http://localhost:3003
- Frontend Landing: http://localhost:3000
- MySQL: localhost:3306

