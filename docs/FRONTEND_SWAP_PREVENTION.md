# Frontend Deployment & Prevention Guide

## Problem: Frontends Getting Swapped on Domains

### What Happened?
- **montralifts.com** was showing the ADMIN interface (should be CLIENT)
- **trader.montralifts.com** was showing the CLIENT interface (should be TRADER)
- **admin.montralifts.com** was showing the TRADER interface (should be ADMIN)

This circular swap indicates either:
1. Docker containers have the wrong code
2. Nginx routing is pointing to wrong containers
3. Docker compose build contexts got mixed up
4. Browser cache showing old interface

---

## Professional Solution

### ✅ Automated Redeployment (RECOMMENDED)

**Always use this script if any frontend is showing on wrong domain:**

```bash
cd /var/www/elevator-ecommerce
./scripts/redeploy-frontends.sh
```

**What this script does:**
1. ✓ Validates source code integrity (confirms each frontend folder has its unique code)
2. ✓ Stops old containers
3. ✓ Rebuilds fresh images without cache
4. ✓ Starts new containers
5. ✓ Waits for health checks
6. ✓ Validates titles match expected interfaces
7. ✓ Reports any issues found

---

## Prevention: How to Avoid This Forever

### 1. **Source Code Folder Structure** (Immutable by design)

```
frontend-client/       ← Only has: cart, checkout, items, orders, favorites
  app/
    ├── cart/
    ├── checkout/
    ├── items/
    ├── favorites/
    ├── orders/
    └── login

frontend-trader/       ← Only has: dashboard folder
  app/
    ├── dashboard/
    └── (auth)/

frontend-admin/        ← Only has: dashboard folder
  app/
    ├── dashboard/
    └── (auth)/
```

**Key Difference:** Only `frontend-client` has these specific folders. This makes it **impossible to confuse** if you just check for one unique folder.

### 2. **Docker Compose Structure** (Hard-coded)

```yaml
frontend-client:
  build:
    context: ./frontend-client      # ← Build from CLIENT source
    dockerfile: Dockerfile
  container_name: elevator-client   # ← Results in CLIENT container
  ports:
    - "3001:3000"                   # ← Maps to port 3001

frontend-trader:
  build:
    context: ./frontend-trader      # ← Build from TRADER source
    dockerfile: Dockerfile
  container_name: elevator-trader   # ← Results in TRADER container
  ports:
    - "3002:3000"                   # ← Maps to port 3002

frontend-admin:
  build:
    context: ./frontend-admin       # ← Build from ADMIN source
    dockerfile: Dockerfile
  container_name: elevator-admin    # ← Results in ADMIN container
  ports:
    - "3003:3000"                   # ← Maps to port 3003
```

**Rule:** Source folder name = Service name = Container name = Port

### 3. **Nginx Routing** (Simple & Direct)

```nginx
upstream client {
    server elevator-client:3000;    # Direct mapping
}

upstream trader {
    server elevator-trader:3000;    # Direct mapping
}

upstream admin {
    server elevator-admin:3000;     # Direct mapping
}

# montralifts.com → elevator-client (CLIENT)
server_name montralifts.com;
proxy_pass http://client;

# trader.montralifts.com → elevator-trader (TRADER)
server_name trader.montralifts.com;
proxy_pass http://trader;

# admin.montralifts.com → elevator-admin (ADMIN)
server_name admin.montralifts.com;
proxy_pass http://admin;
```

**Rule:** Upstream name = Container name (without `elevator-` prefix)

### 4. **Docker Image Labels** (Identification)

Each Dockerfile has a label that identifies what it is:

```dockerfile
LABEL frontend.type="client" frontend.name="Customer Shopping Interface"
LABEL frontend.type="trader" frontend.name="Supplier/Trader Portal"
LABEL frontend.type="admin" frontend.name="Admin Dashboard"
```

Check with:
```bash
docker inspect elevator-client --format='{{index .Config.Labels "frontend.name"}}'
```

---

## Validation Scripts

### 1. **Quick Validation** (Check current state)

```bash
./scripts/validate-deployment.sh
```

Shows:
- ✓ Source code integrity
- ✓ Container package names
- ✓ HTML page titles

### 2. **Full Redeployment** (Fix if wrong)

```bash
./scripts/redeploy-frontends.sh
```

Does full rebuild with validation.

---

## Testing After Deployment

### Step 1: Test Locally (Before production)

```bash
# Direct port tests
curl http://localhost:3001 | grep "<title>"   # Should say "Client"
curl http://localhost:3002 | grep "<title>"   # Should say "Trader"
curl http://localhost:3003 | grep "<title>"   # Should say "Admin"
```

### Step 2: Test Production Domains (After nginx reload)

Open in browser (incognito/private mode):
- `https://montralifts.com` → Should show CLIENT (shopping interface)
- `https://trader.montralifts.com` → Should show TRADER (supplier dashboard)
- `https://admin.montralifts.com` → Should show ADMIN (admin panel)

### Step 3: Clear Cache If Seeing Old Interface

Browser cache can show old interface for hours. Solution:
- Use **Incognito/Private mode** to test
- Or use: `Ctrl+Shift+Delete` → Clear all cache
- Or access directly: `https://domain/?nocache=1`

---

## Deployment Checklist

Use this before going live:

```bash
# 1. Run full redeployment
./scripts/redeploy-frontends.sh

# 2. Verify with validation script
./scripts/validate-deployment.sh

# 3. Reload nginx to apply routing
docker compose exec nginx nginx -s reload

# 4. Test each port locally
for port in 3001 3002 3003; do
  echo "Port $port:"
  curl -s http://localhost:$port | grep "<title>"
done

# 5. Test in incognito mode:
# - https://montralifts.com (should be CLIENT)
# - https://trader.montralifts.com (should be TRADER)
# - https://admin.montralifts.com (should be ADMIN)

# 6. If all good, you're done! ✅
```

---

## Emergency Fix (If Something's Wrong)

```bash
# Stop everything
docker compose down

# Remove old images to start fresh
docker rmi elevator-ecommerce-frontend-client
docker rmi elevator-ecommerce-frontend-trader
docker rmi elevator-ecommerce-frontend-admin

# Rebuild and start
./scripts/redeploy-frontends.sh

# Reload nginx
docker compose exec nginx nginx -s reload

# Validate
./scripts/validate-deployment.sh
```

---

## Key Rules to Remember

1. **Never manually swap container names** - Always rebuild
2. **Don't change docker-compose service names** - They match source folders for reason
3. **Clear browser cache after deployment** - Old HTML cached for hours
4. **Always run validation scripts** - Before testing on production
5. **Use incognito mode for testing** - Avoid browser cache issues
6. **Run redeploy script instead of manual commands** - It validates everything

---

## Technical Details

### Why Was This Happening?

The frontends got swapped likely due to:
1. **Container name mismatch** - Containers running code from wrong build context
2. **Nginx cache** - Old routing cached in nginx
3. **Browser cache** - Old HTML cached locally
4. **Manual intervention** - Someone accidentally swapped service names in docker-compose

### How The Solution Works

1. **Source Code Validation** - Check for unique folders only client has (cart, checkout)
2. **Fresh Builds** - `--no-cache` forces complete rebuild from source
3. **Immediate Testing** - Validates HTML titles match expected interface
4. **nginx Reload** - Forces fresh routing without Docker restart
5. **Automated Checks** - Script confirms each step worked

### One-Way Mapping

The solution uses a "one-way" mapping that's impossible to mix up:

```
frontend-client folder
    ↓ (source)
frontend-client service (docker-compose)
    ↓ (builds)
elevator-ecommerce-frontend-client Docker image
    ↓ (creates)
elevator-client container
    ↓ (runs on)
localhost:3001
    ↓ (nginx maps)
montralifts.com
```

If any step is wrong, the validation script catches it.

---

## Questions?

- **Frontends showing wrong interface?** → Run `./scripts/redeploy-frontends.sh`
- **Want to verify current state?** → Run `./scripts/validate-deployment.sh`
- **Need to check nginx routing?** → Check `/var/www/elevator-ecommerce/nginx/conf.d/elevator.conf`
- **Seeing old interface in browser?** → Use incognito mode or clear cache
