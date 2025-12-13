# CMS Admin Quick Start Guide

## 🚀 Getting Started

### 1. Start the Services

```bash
cd /var/www/elevator-ecommerce

# Start all containers
docker-compose up -d

# Or rebuild if you have local changes
docker-compose up -d --build
```

### 2. Access the Admin Panel

**URL:** `http://localhost:3001/login` (or your configured admin port)

**Test Admin Account:**
- Email: `admin@example.com`
- Password: Ask the team or check `.env` file

### 3. Navigate to CMS

Once logged in:
1. Look for **"CMS"** in the left sidebar (Palette icon)
2. Or click directly on any CMS section:
   - Banners
   - Lift Types
   - Portfolio
   - Blog Posts
   - Clients

---

## 🧪 Testing Workflows

### Test 1: Create a Banner

1. Go to **CMS → Banners**
2. Click **"New Banner"**
3. Fill in:
   - Title (English): "Welcome to Elevators"
   - Title (Arabic): "مرحبا بك في المصاعد"
   - Description: "Your trusted elevator provider"
   - Image URL: `https://via.placeholder.com/1920x600`
   - Link: `/products`
   - Order: `1`
   - Active: ✓ checked
4. Click **"Create Banner"**
5. Verify success toast notification
6. Banner appears in the list

### Test 2: Create a Lift Type

1. Go to **CMS → Lift Types**
2. Click **"New Lift Type"**
3. Fill in:
   - Name: "Residential Elevator"
   - Click **"Generate"** next to Slug (auto-fills: `residential-elevator`)
   - Description (En): "Perfect for residential buildings"
   - Description (Ar): "مثالي للمباني السكنية"
   - Icon URL: `https://via.placeholder.com/100x100`
   - Image URL: `https://via.placeholder.com/400x300`
   - Order: `1`
   - Active: ✓ checked
   - SEO Title (En): "Best Residential Elevator"
   - SEO Description: "..."
4. Click **"Create Lift Type"**
5. Verify in list

### Test 3: Create Portfolio Project

1. Go to **CMS → Portfolio**
2. Click **"Add Project"**
3. Fill in:
   - Title (En): "Business Tower Renovation"
   - Click **"Generate"** for slug
   - Location: "Downtown, Cairo"
   - Elevator Type: "Commercial, 8 Passenger"
   - Image URL: `https://via.placeholder.com/600x400`
   - Order: `1`
   - Active: ✓ checked
4. Click **"Create Project"**
5. Verify in list

### Test 4: Create Blog Post

1. Go to **CMS → Blog Posts**
2. Click **"New Post"**
3. Fill in:
   - Title (En): "5 Benefits of Modern Elevators"
   - Title (Ar): "5 فوائد للمصاعد الحديثة"
   - Click **"Generate"** for slug
   - Excerpt (En): "Learn why modern elevators matter"
   - Excerpt (Ar): "تعرف على أهمية المصاعد الحديثة"
   - Content (En): "# Introduction\n\nModern elevators provide..."
   - Content (Ar): "# مقدمة\n\nتوفر المصاعد الحديثة..."
   - Publish immediately: ✓ checked
4. Click **"Create Post"**
5. Verify in list with "Published" badge

### Test 5: Create Client

1. Go to **CMS → Clients**
2. Click **"Add Client"**
3. Fill in:
   - Client Name: "ABC Building Group"
   - Logo URL: `https://via.placeholder.com/200x100`
   - Website: `https://www.example.com`
   - Display Order: `1`
   - Display this client: ✓ checked
4. Click **"Add Client"**
5. Verify logo preview appears and item in list

### Test 6: Edit Content

1. On any CMS list page (e.g., Banners)
2. Find an item in the table
3. Click the **Pencil (Edit)** button
4. Modify a field (e.g., title)
5. Click **"Update Banner"** (or relevant entity)
6. Verify success toast and list updates

### Test 7: Toggle Status

1. On any list page
2. Find an item
3. Click the **Eye (Show/Hide)** button for status toggle
4. Verify badge changes (Active → Hidden, or Published → Draft)

### Test 8: Delete Content

1. On any list page
2. Find an item
3. Click the **Trash (Delete)** button
4. Confirm in the dialog: Click **"Delete"**
5. Verify success toast
6. Item disappears from list

### Test 9: Pagination

1. On any CMS list page
2. Create multiple items (10+)
3. Use **"Next"** and **"Previous"** buttons
4. Verify items paginate correctly

---

## 🔧 Troubleshooting

### Issue: "Cannot read property 'x' of undefined"

**Solution:**
- Check API base URL in `frontend-admin/lib/api/client.ts` line 4
- Default: `http://localhost:4422/api/v1`
- Verify backend is running: `docker ps | grep backend`

### Issue: "401 Unauthorized"

**Solution:**
- Make sure you're logged in as an admin user
- Check localStorage has a valid JWT token
- Verify user has `role: 'ADMIN'`

### Issue: Image preview not showing

**Solution:**
- Check the image URL is publicly accessible
- Try: `https://via.placeholder.com/600x400`
- Check CORS settings in backend

### Issue: Slug auto-generation not working

**Solution:**
- Enter a title first (English title field)
- Then click **"Generate"** button
- Slug should auto-fill from title

### Issue: "Field 'x' is required"

**Solution:**
- Check form validation
- All fields marked with `*` are required
- Some fields (SEO) are optional

---

## 📊 Monitoring

### Check Backend Logs

```bash
docker logs -f elevator-backend
```

### Check Frontend Logs

```bash
docker logs -f elevator-admin
```

### Database Inspection

```bash
# Connect to database
mysql -h 127.0.0.1 -u root -p

# Show CMS tables
USE elevator_ecommerce;
SHOW TABLES LIKE '%banner%';
SHOW TABLES LIKE '%lift%';
```

---

## 🎯 Testing Checklist

### Functionality ✓
- [ ] Create banner
- [ ] Edit banner
- [ ] Delete banner
- [ ] Toggle banner status
- [ ] Create lift type (with slug auto-gen)
- [ ] Edit lift type
- [ ] Delete lift type
- [ ] Toggle lift type status
- [ ] Create portfolio project
- [ ] Edit portfolio project
- [ ] Delete portfolio project
- [ ] Toggle portfolio status
- [ ] Create blog post
- [ ] Publish/Unpublish blog post
- [ ] Edit blog post
- [ ] Delete blog post
- [ ] Create client
- [ ] Edit client
- [ ] Delete client
- [ ] Toggle client visibility

### UI/UX ✓
- [ ] All pages load without errors
- [ ] Forms validate required fields
- [ ] Error toasts appear on failures
- [ ] Success toasts appear on success
- [ ] Pagination works on all pages
- [ ] Image previews display correctly
- [ ] Loading states show while fetching
- [ ] Mobile menu works
- [ ] Sidebar navigation highlights active page
- [ ] Delete confirmation dialog appears

### Integration ✓
- [ ] Backend returns correct status codes
- [ ] API validation rejects invalid data
- [ ] 403 Forbidden for non-admin users
- [ ] 401 Unauthorized for expired tokens
- [ ] Pagination metadata correct
- [ ] Deleted items actually removed from DB
- [ ] Slug uniqueness enforced

---

## 📝 Notes

- All CMS content is editable in real-time
- Changes appear immediately on the website (after page refresh)
- Images stored as URLs (not uploaded)
- Blog content supports HTML (rich text later)
- SEO fields are optional
- All timestamps are automatically managed
- Timezone: Check backend `process.env.TZ`

---

## 🆘 Support

**Common Links:**
- Admin Login: `http://localhost:3001/login`
- Dashboard: `http://localhost:3001/dashboard`
- CMS: `http://localhost:3001/cms`
- API Docs: `http://localhost:4422/api`

**Files to Check:**
- Backend config: `backend/.env`
- Frontend config: `frontend-admin/.env.local`
- Database: `backend/prisma/schema.prisma`
- API client: `frontend-admin/lib/api/client.ts`
