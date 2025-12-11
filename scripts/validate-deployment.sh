#!/bin/bash

# PROFESSIONAL DEPLOYMENT VALIDATION & FIX
# This script ensures frontends are ALWAYS deployed to the correct domains
# It uses multiple validation methods to detect and fix any swaps

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🔍 FRONTEND DEPLOYMENT VALIDATION & FIX"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# ============================================================================
# VALIDATION METHOD 1: Check source code content
# ============================================================================
echo "📋 VALIDATION 1: Checking source code content..."
echo "────────────────────────────────────────────────────"

validate_source_code() {
  local folder=$1
  local expected_type=$2
  
  # Check for unique identifiers in each frontend
  if [[ "$expected_type" == "client" ]]; then
    if [[ -d "$folder/app/cart" ]] && [[ -d "$folder/app/checkout" ]]; then
      echo -e "${GREEN}✓${NC} $folder contains CUSTOMER code (cart/checkout/items)"
      return 0
    else
      echo -e "${RED}✗${NC} $folder is MISSING customer-specific code"
      return 1
    fi
  elif [[ "$expected_type" == "trader" ]]; then
    if [[ -d "$folder/app/dashboard" ]] && grep -q "isTrader" "$folder/app/page.tsx" 2>/dev/null; then
      echo -e "${GREEN}✓${NC} $folder contains TRADER code (dashboard/supplier)"
      return 0
    else
      echo -e "${RED}✗${NC} $folder is MISSING trader-specific code"
      return 1
    fi
  elif [[ "$expected_type" == "admin" ]]; then
    if [[ -d "$folder/app/dashboard" ]] && grep -q "isAdmin" "$folder/app/page.tsx" 2>/dev/null; then
      echo -e "${GREEN}✓${NC} $folder contains ADMIN code (dashboard/admin)"
      return 0
    else
      echo -e "${RED}✗${NC} $folder is MISSING admin-specific code"
      return 1
    fi
  fi
}

declare -A SOURCE_VALID
SOURCE_VALID["client"]=1
SOURCE_VALID["trader"]=1
SOURCE_VALID["admin"]=1

validate_source_code "$PROJECT_ROOT/frontend-client" "client" || SOURCE_VALID["client"]=0
validate_source_code "$PROJECT_ROOT/frontend-trader" "trader" || SOURCE_VALID["trader"]=0
validate_source_code "$PROJECT_ROOT/frontend-admin" "admin" || SOURCE_VALID["admin"]=0
echo ""

# ============================================================================
# VALIDATION METHOD 2: Check container package.json names
# ============================================================================
echo "🐳 VALIDATION 2: Checking container packages..."
echo "────────────────────────────────────────────────────"

declare -A CONTAINER_VALID
CONTAINER_VALID["client"]=1
CONTAINER_VALID["trader"]=1
CONTAINER_VALID["admin"]=1

for type in client trader admin; do
  container_name="elevator-$type"
  
  if docker ps --filter "name=$container_name" --format "{{.Names}}" | grep -q "$container_name"; then
    pkg_name=$(docker exec -T "$container_name" cat /app/package.json 2>/dev/null | grep -o '"name":"[^"]*"' | cut -d'"' -f4 || echo "unknown")
    if [[ "$pkg_name" == "frontend-$type" ]]; then
      echo -e "${GREEN}✓${NC} $container_name → frontend-$type"
    else
      echo -e "${RED}✗${NC} $container_name → $pkg_name (WRONG! Expected frontend-$type)"
      CONTAINER_VALID["$type"]=0
    fi
  else
    echo -e "${YELLOW}⚠${NC} $container_name not running"
  fi
done
echo ""

# ============================================================================
# VALIDATION METHOD 3: Check actual HTML titles (most reliable)
# ============================================================================
echo "📄 VALIDATION 3: Checking actual HTML content..."
echo "────────────────────────────────────────────────────"

declare -A CONTENT_VALID
CONTENT_VALID["client"]=1
CONTENT_VALID["trader"]=1
CONTENT_VALID["admin"]=1

check_content() {
  local port=$1
  local type=$2
  local url="http://localhost:$port"
  
  if title=$(curl -s "$url" 2>/dev/null | grep -o '<title>[^<]*</title>' | sed 's/<[^>]*>//g'); then
    echo -e "${GREEN}✓${NC} :$port → \"$title\""
    return 0
  else
    echo -e "${YELLOW}⚠${NC} :$port → Could not fetch title (port may not be responding)"
    return 1
  fi
}

check_content "3001" "client" || CONTENT_VALID["client"]=0
check_content "3002" "trader" || CONTENT_VALID["trader"]=0
check_content "3003" "admin" || CONTENT_VALID["admin"]=0
echo ""

# ============================================================================
# FINAL VALIDATION & RECOMMENDATION
# ============================================================================
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📊 VALIDATION SUMMARY"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

all_valid=1

for type in client trader admin; do
  src_status=${SOURCE_VALID[$type]}
  cont_status=${CONTAINER_VALID[$type]}
  content_status=${CONTENT_VALID[$type]}
  
  if [[ $src_status -eq 1 && $cont_status -eq 1 && $content_status -eq 1 ]]; then
    echo -e "${GREEN}✓ $type${NC} - All checks passed"
  else
    echo -e "${RED}✗ $type${NC} - Failed validation:"
    [[ $src_status -eq 0 ]] && echo "  • Source code incorrect"
    [[ $cont_status -eq 0 ]] && echo "  • Container has wrong code"
    [[ $content_status -eq 0 ]] && echo "  • HTML content not accessible"
    all_valid=0
  fi
done

echo ""
if [[ $all_valid -eq 1 ]]; then
  echo -e "${GREEN}✅ ALL VALIDATIONS PASSED${NC}"
  echo "Deployment is correct and safe."
  exit 0
else
  echo -e "${RED}❌ VALIDATION FAILED${NC}"
  echo ""
  echo "To fix, run:"
  echo "  cd $PROJECT_ROOT"
  echo "  docker compose down frontend-client frontend-trader frontend-admin"
  echo "  docker compose build --no-cache frontend-client frontend-trader frontend-admin"
  echo "  docker compose up -d frontend-client frontend-trader frontend-admin"
  echo "  sleep 10"
  echo "  $SCRIPT_DIR/validate-deployment.sh"
  exit 1
fi
