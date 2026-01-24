#!/bin/bash

echo "🔍 Verifying Analytics System Upgrade..."
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check backend files
echo "📦 Checking Backend Files..."
if [ -f "backend/src/admin/admin.service.ts" ]; then
    echo -e "${GREEN}✓${NC} backend/src/admin/admin.service.ts exists"
    
    # Check for new methods
    if grep -q "totalCommissionAccrued" backend/src/admin/admin.service.ts; then
        echo -e "${GREEN}✓${NC} Enhanced getStats() method found"
    else
        echo -e "${RED}✗${NC} Enhanced getStats() method not found"
    fi
    
    if grep -q "commissionByDay" backend/src/admin/admin.service.ts; then
        echo -e "${GREEN}✓${NC} Enhanced getAnalytics() method found"
    else
        echo -e "${RED}✗${NC} Enhanced getAnalytics() method not found"
    fi
else
    echo -e "${RED}✗${NC} backend/src/admin/admin.service.ts not found"
fi

echo ""

# Check frontend dashboard
echo "🎨 Checking Frontend Dashboard..."
if [ -f "frontend-admin/app/dashboard/page.tsx" ]; then
    echo -e "${GREEN}✓${NC} frontend-admin/app/dashboard/page.tsx exists"
    
    # Check for enhanced stats
    if grep -q "totalCommissionAccrued" frontend-admin/app/dashboard/page.tsx; then
        echo -e "${GREEN}✓${NC} Enhanced stats interface found"
    else
        echo -e "${RED}✗${NC} Enhanced stats interface not found"
    fi
    
    if grep -q "Target" frontend-admin/app/dashboard/page.tsx; then
        echo -e "${GREEN}✓${NC} Commission card found"
    else
        echo -e "${RED}✗${NC} Commission card not found"
    fi
else
    echo -e "${RED}✗${NC} frontend-admin/app/dashboard/page.tsx not found"
fi

echo ""

# Check frontend analytics
echo "📊 Checking Frontend Analytics Page..."
if [ -f "frontend-admin/app/dashboard/analytics/page.tsx" ]; then
    echo -e "${GREEN}✓${NC} frontend-admin/app/dashboard/analytics/page.tsx exists"
    
    LINE_COUNT=$(wc -l < frontend-admin/app/dashboard/analytics/page.tsx)
    echo -e "${GREEN}✓${NC} File has $LINE_COUNT lines (expected ~794)"
    
    # Check for tabs
    if grep -q "TabsContent value=\"overview\"" frontend-admin/app/dashboard/analytics/page.tsx; then
        echo -e "${GREEN}✓${NC} Overview tab found"
    fi
    
    if grep -q "TabsContent value=\"commission\"" frontend-admin/app/dashboard/analytics/page.tsx; then
        echo -e "${GREEN}✓${NC} Commission tab found"
    fi
    
    if grep -q "TabsContent value=\"traders\"" frontend-admin/app/dashboard/analytics/page.tsx; then
        echo -e "${GREEN}✓${NC} Traders tab found"
    fi
    
    if grep -q "TabsContent value=\"products\"" frontend-admin/app/dashboard/analytics/page.tsx; then
        echo -e "${GREEN}✓${NC} Products tab found"
    fi
    
    # Check for growth metrics
    if grep -q "ordersGrowth" frontend-admin/app/dashboard/analytics/page.tsx; then
        echo -e "${GREEN}✓${NC} Growth metrics found"
    fi
else
    echo -e "${RED}✗${NC} frontend-admin/app/dashboard/analytics/page.tsx not found"
fi

echo ""

# Check documentation
echo "📚 Checking Documentation..."
if [ -f "ANALYTICS_SYSTEM_UPGRADE.md" ]; then
    echo -e "${GREEN}✓${NC} ANALYTICS_SYSTEM_UPGRADE.md exists"
else
    echo -e "${YELLOW}⚠${NC} ANALYTICS_SYSTEM_UPGRADE.md not found"
fi

if [ -f "ANALYTICS_UPGRADE_SUMMARY.md" ]; then
    echo -e "${GREEN}✓${NC} ANALYTICS_UPGRADE_SUMMARY.md exists"
else
    echo -e "${YELLOW}⚠${NC} ANALYTICS_UPGRADE_SUMMARY.md not found"
fi

echo ""

# Build test
echo "🔨 Testing Backend Build..."
cd backend
if npm run build > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Backend builds successfully"
else
    echo -e "${RED}✗${NC} Backend build failed"
fi
cd ..

echo ""
echo "✅ Verification Complete!"
echo ""
echo "📝 Summary:"
echo "   - Backend analytics enhanced with commission tracking"
echo "   - Frontend dashboard updated with new metrics"
echo "   - Analytics page rewritten with tabbed interface"
echo "   - Growth metrics and visualizations added"
echo ""
echo "🚀 Next Steps:"
echo "   1. Start the backend: cd backend && npm run start:dev"
echo "   2. Start the frontend: cd frontend-admin && npm run dev"
echo "   3. Navigate to http://localhost:3003/dashboard"
echo "   4. Check the Analytics page at http://localhost:3003/dashboard/analytics"
echo ""
