# Deployment Verification Checklist

This checklist ensures frontends are deployed correctly to avoid switching frontend interfaces.

## Quick Check
```bash
# Run this to verify deployment is correct
./scripts/validate-deployment.sh
```

**Expected Output:**
```
✓ elevator-client: Customer Shopping Interface → montralifts.com
✓ elevator-trader: Supplier/Trader Portal → trader.montralifts.com
✓ elevator-admin: Admin Dashboard → admin.montralifts.com
```

## Frontend Identification

Each frontend is uniquely identified by:

### 1. **Container Labels** (Built into Docker images)
```bash
docker inspect elevator-client --format='{{index .Config.Labels "frontend.name"}}'
docker inspect elevator-trader --format='{{index .Config.Labels "frontend.name"}}'
docker inspect elevator-admin --format='{{index .Config.Labels "frontend.name"}}'
```

### 2. **Source Directories**
- `./frontend-client` → Customer shopping interface (Product browsing, cart, orders)
- `./frontend-trader` → Supplier portal (Product listings, supplier dashboard)
- `./frontend-admin` → Admin dashboard (System administration, user management)

### 3. **Docker Compose Mapping**
```yaml
frontend-client:
  context: ./frontend-client  # ← Customer interface
  container_name: elevator-client
  ports: "3001:3000"

frontend-trader:
  context: ./frontend-trader  # ← Supplier interface
  container_name: elevator-trader
  ports: "3002:3000"

frontend-admin:
  context: ./frontend-admin   # ← Admin interface
  container_name: elevator-admin
  ports: "3003:3000"
```

### 4. **Nginx Routing**
```nginx
# Customer site
server_name montralifts.com www.montralifts.com;
proxy_pass http://client;  # → elevator-client:3000

# Supplier portal
server_name trader.montralifts.com;
proxy_pass http://trader;  # → elevator-trader:3000

# Admin dashboard
server_name admin.montralifts.com;
proxy_pass http://admin;   # → elevator-admin:3000
```

## Deployment Steps (Safe)

If you need to redeploy frontends:

```bash
# 1. Stop old containers
docker compose down frontend-client frontend-trader frontend-admin

# 2. Rebuild with fresh images (no cache)
docker compose build --no-cache frontend-client frontend-trader frontend-admin

# 3. Start containers
docker compose up -d frontend-client frontend-trader frontend-admin

# 4. Wait for health checks
sleep 10

# 5. Verify deployment
./scripts/validate-deployment.sh
```

## Troubleshooting Wrong Frontend on Domain

If you see the wrong interface on a domain:

1. **Check which container is running which code:**
   ```bash
   docker compose exec frontend-client cat /app/package.json | grep name
   docker compose exec frontend-trader cat /app/package.json | grep name
   docker compose exec frontend-admin cat /app/package.json | grep name
   ```

2. **Verify nginx is routing correctly:**
   ```bash
   cat /var/www/elevator-ecommerce/nginx/conf.d/elevator.conf | grep -A 5 "proxy_pass"
   ```

3. **If still wrong, do full rebuild:**
   ```bash
   docker compose down frontend-client frontend-trader frontend-admin
   docker compose build --no-cache frontend-client frontend-trader frontend-admin
   docker compose up -d frontend-client frontend-trader frontend-admin
   docker compose exec nginx nginx -s reload
   sleep 10
   ./scripts/validate-deployment.sh
   ```

## Why This Happened Before

The issue was likely caused by:
1. Container restart or crash without proper redeployment
2. Docker compose service definitions getting mixed up during development
3. Nginx cache showing old routing
4. Browser caching showing old interface

## Prevention

- Always run `./scripts/validate-deployment.sh` after deployments
- Use the Dockerfile labels to identify containers: `docker inspect <container> --format='{{.Config.Labels}}'`
- Keep source code directories (`frontend-client`, `frontend-trader`, `frontend-admin`) clearly separated
- Don't manually rename containers outside of docker-compose
- Clear browser cache when testing (use incognito mode)
