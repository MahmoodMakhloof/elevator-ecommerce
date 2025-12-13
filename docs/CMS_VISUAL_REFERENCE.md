# Admin CMS - Visual Reference Guide

## 🗂️ Navigation Map

```
Admin Dashboard (http://localhost:3001/dashboard)
│
├─ MAIN SECTIONS
│  ├─ Dashboard
│  ├─ Analytics
│  ├─ Traders
│  ├─ Items
│  ├─ Orders
│  ├─ Payments
│  ├─ Categories
│  ├─ Users
│  ├─ Support
│  └─ Settings
│
└─ CMS SECTION (http://localhost:3001/cms)
   │
   ├─ Banners (http://localhost:3001/cms/banners)
   │  ├─ List View (paginated table)
   │  └─ Add/Edit Modal
   │     └─ BannerForm Component
   │
   ├─ Lift Types (http://localhost:3001/cms/lift-types)
   │  ├─ List View (paginated table)
   │  └─ Add/Edit Modal
   │     └─ LiftTypeForm Component
   │
   ├─ Portfolio (http://localhost:3001/cms/portfolio)
   │  ├─ List View (paginated table)
   │  └─ Add/Edit Modal
   │     └─ PortfolioForm Component
   │
   ├─ Blog Posts (http://localhost:3001/cms/blog)
   │  ├─ List View (paginated table)
   │  └─ Add/Edit Modal
   │     └─ BlogForm Component
   │
   └─ Clients (http://localhost:3001/cms/clients)
      ├─ List View (paginated table)
      └─ Add/Edit Modal
         └─ ClientForm Component
```

---

## 📊 Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    ADMIN CREATES/EDITS CONTENT                  │
│                  (frontend-admin web browser)                    │
│                                                                   │
│  User clicks "New Banner" → BannerForm opens                     │
│  User fills form fields → Validation runs                        │
│  User clicks "Create" → Form submits                             │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ HTTP POST/PATCH Request
                           │ + JWT Token in Authorization header
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                    BACKEND API (NestJS)                         │
│                 (http://localhost:4422/api/v1)                  │
│                                                                   │
│  BannersController receives request                              │
│  @Roles('ADMIN') decorator validates admin access               │
│  Service.create() processes data                                 │
│  DTO validates all fields (class-validator)                      │
│  Service stores in Prisma                                        │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ ORM Query (Prisma)
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                    DATABASE (MySQL)                              │
│                   (Banner table row created)                     │
│                                                                   │
│  INSERT INTO Banner (title, description, image, ...)            │
│  VALUES ('Welcome', 'Your banner text', 'image.jpg', ...)       │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ Response returned
                           │ { id, title, ... }
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                  FRONTEND UPDATES STATE                          │
│                                                                   │
│  API response received → Success toast shown                     │
│  Component state updated → New item added to list                │
│  Modal closed → User sees banner in table                        │
│  "✓ Banner created successfully"                                │
└──────────────────────────────────────────────────────────────────┘
```

---

## 🔄 Component Interaction Flow

### Create/Edit Banner Workflow

```
┌─────────────────┐
│  BannersPage    │  State: {banners, loading, editingBanner, ...}
│   (page.tsx)    │
└────────┬────────┘
         │
         ├─ useEffect() → fetchBanners() 
         │   └─ apiClient.getAdminBanners()
         │
         ├─ handleFormSubmit(data)
         │   ├─ If editing: updateAdminBanner()
         │   └─ If creating: createAdminBanner()
         │
         ├─ handleDelete(id)
         │   └─ deleteAdminBanner()
         │
         ├─ handleToggleActive(id)
         │   └─ toggleAdminBannerStatus()
         │
         └─ Renders:
            ├─ List view (Table + data)
            ├─ "New Banner" button
            ├─ If showForm: BannerForm component
            └─ AlertDialog for delete confirmation

┌──────────────────────┐
│   BannerForm         │  Props: {banner?, onSubmit, onCancel}
│ (BannerForm.tsx)     │
└────────┬─────────────┘
         │
         ├─ State: {formData, loading}
         │
         ├─ handleChange(field, value)
         │   └─ Updates formData state
         │
         ├─ generateSlug()
         │   └─ Creates URL-friendly slug from title
         │
         ├─ handleSubmit(e)
         │   ├─ Validate form
         │   └─ Call onSubmit(formData)
         │
         └─ Renders:
            ├─ Input: title (EN)
            ├─ Input: title (AR)
            ├─ Textarea: description (EN)
            ├─ Textarea: description (AR)
            ├─ Input: image URL
            ├─ Image preview
            ├─ Input: link
            ├─ Checkbox: active
            ├─ Button: Submit
            └─ Button: Cancel
```

---

## 📋 Form Structure Example: Lift Type

```
LiftTypeForm
│
├─ Section: Basic Info
│  ├─ Label: "Name"
│  ├─ Input: name (required)
│  │
│  ├─ Label: "Slug (URL-friendly)"
│  ├─ Input: slug (required)
│  └─ Button: "Generate"
│
├─ Section: Descriptions
│  ├─ Label: "Description (English)"
│  ├─ Textarea: descriptionEn
│  │
│  ├─ Label: "Description (Arabic)"
│  └─ Textarea: descriptionAr
│
├─ Section: Media
│  ├─ Label: "Icon URL"
│  ├─ Input: icon (URL)
│  │
│  ├─ Label: "Image URL"
│  ├─ Input: image (URL)
│  └─ Image Preview (thumbnail)
│
├─ Section: Display
│  ├─ Label: "Display Order"
│  ├─ Input: order (number)
│  │
│  ├─ Label: "Active"
│  └─ Checkbox: active
│
├─ Section: SEO (Optional)
│  ├─ Label: "SEO Title (EN)"
│  ├─ Input: seoTitleEn
│  │
│  ├─ Label: "SEO Description (EN)"
│  ├─ Textarea: seoDescriptionEn
│  │
│  ├─ Label: "Keywords"
│  ├─ Input: seoKeywords
│  │
│  ├─ Label: "SEO Image URL"
│  └─ Input: seoImage
│
└─ Section: Actions
   ├─ Button: "Cancel"
   └─ Button: "Submit"
```

---

## 🗃️ Database Schema Diagram

```
┌─────────────────────────────┐
│          Banner              │
├─────────────────────────────┤
│ id (UUID, PK)               │
│ titleEn (String)            │
│ titleAr (String)            │
│ descriptionEn (String?)     │
│ descriptionAr (String?)     │
│ imageUrl (String)           │
│ link (String?)              │
│ order (Int)                 │
│ isActive (Boolean)          │
│ createdAt (DateTime)        │
│ updatedAt (DateTime)        │
└─────────────────────────────┘

┌──────────────────────────────────┐
│          LiftType                │
├──────────────────────────────────┤
│ id (UUID, PK)                    │
│ name (String)                    │
│ slug (String, UNIQUE)            │
│ descriptionEn (String)           │
│ descriptionAr (String)           │
│ icon (String?)                   │
│ image (String?)                  │
│ order (Int)                      │
│ isActive (Boolean)               │
│ seoTitleEn (String?)             │
│ seoDescriptionEn (String?)       │
│ seoKeywords (String?)            │
│ seoImage (String?)               │
│ createdAt (DateTime)             │
│ updatedAt (DateTime)             │
└──────────────────────────────────┘

┌──────────────────────────────────┐
│       PortfolioProject           │
├──────────────────────────────────┤
│ id (UUID, PK)                    │
│ titleEn (String)                 │
│ titleAr (String)                 │
│ slug (String, UNIQUE)            │
│ locationEn (String)              │
│ locationAr (String)              │
│ elevatorType (String)            │
│ image (String)                   │
│ order (Int)                      │
│ isActive (Boolean)               │
│ seoTitleEn (String?)             │
│ seoDescriptionEn (String?)       │
│ seoKeywords (String?)            │
│ seoImage (String?)               │
│ createdAt (DateTime)             │
│ updatedAt (DateTime)             │
└──────────────────────────────────┘

┌──────────────────────────────────┐
│         BlogPost                 │
├──────────────────────────────────┤
│ id (UUID, PK)                    │
│ titleEn (String)                 │
│ titleAr (String)                 │
│ slug (String, UNIQUE)            │
│ excerptEn (String?)              │
│ excerptAr (String?)              │
│ contentEn (String)               │
│ contentAr (String)               │
│ published (Boolean)              │
│ publishedAt (DateTime?)          │
│ createdAt (DateTime)             │
│ updatedAt (DateTime)             │
└──────────────────────────────────┘

┌──────────────────────────────────┐
│          Client                  │
├──────────────────────────────────┤
│ id (UUID, PK)                    │
│ name (String)                    │
│ logo (String)                    │
│ website (String?)                │
│ active (Boolean)                 │
│ order (Int)                      │
│ createdAt (DateTime)             │
│ updatedAt (DateTime)             │
└──────────────────────────────────┘
```

---

## 🔌 API Endpoints Summary

### CRUD Pattern for Each Entity

```
GET    /api/v1/admin/cms/[entity]?page=1&limit=20
       └─ Returns: { data: [...], meta: { page, pages, total } }

GET    /api/v1/admin/cms/[entity]/:id
       └─ Returns: { ... } (single entity)

POST   /api/v1/admin/cms/[entity]
       └─ Body: { titleEn, titleAr, ... }
       └─ Returns: { id, ... } (created entity)

PATCH  /api/v1/admin/cms/[entity]/:id
       └─ Body: { titleEn, ... } (partial update)
       └─ Returns: { ... } (updated entity)

DELETE /api/v1/admin/cms/[entity]/:id
       └─ Returns: { success: true }

PATCH  /api/v1/admin/cms/[entity]/:id/toggle-status
       └─ Returns: { ... } (with toggled status)

PATCH  /api/v1/admin/cms/blog/:id/publish
       └─ Returns: { published: true, publishedAt: "..." }

PATCH  /api/v1/admin/cms/blog/:id/unpublish
       └─ Returns: { published: false }
```

---

## 🎨 UI Component Hierarchy

```
AdminLayout
│
└─ DashboardLayout (for /dashboard/*)
│  │
│  ├─ Sidebar
│  │  └─ Navigation Menu
│  │     └─ CMS Submenu (collapsible)
│  │        ├─ Banners
│  │        ├─ Lift Types
│  │        ├─ Portfolio
│  │        ├─ Blog Posts
│  │        └─ Clients
│  │
│  └─ Main Content
│
└─ CMSLayout (for /cms/*)
   │
   ├─ Sidebar
   │  └─ CMS Navigation
   │     ├─ Banners
   │     ├─ Lift Types
   │     ├─ Portfolio
   │     ├─ Blog Posts
   │     └─ Clients
   │
   └─ Main Content
      │
      ├─ EntityPage (banners/page.tsx, etc.)
      │  │
      │  ├─ Header (title + "New Entity" button)
      │  │
      │  ├─ Form Section (conditional)
      │  │  └─ EntityForm Component
      │  │
      │  ├─ List Section
      │  │  ├─ Table Header
      │  │  ├─ TableRows (with edit/delete/toggle buttons)
      │  │  └─ Pagination Controls
      │  │
      │  └─ AlertDialog (for delete confirmation)
      │
      └─ Toaster (for notifications)
```

---

## 🔄 State Management Pattern

### Per-Entity Page State

```typescript
// Example: BannersPage state
const [banners, setBanners] = useState<Banner[]>([])       // List of items
const [loading, setLoading] = useState(true)               // Loading state
const [page, setPage] = useState(1)                        // Current page
const [totalPages, setTotalPages] = useState(1)            // Total pages
const [showForm, setShowForm] = useState(false)            // Show/hide form modal
const [editingBanner, setEditingBanner] = useState(null)   // Item being edited
const [deletingId, setDeletingId] = useState(null)         // Item being deleted
```

### Flow Pattern

```
1. Component mounts
   └─ useEffect: fetchItems()

2. User clicks "New Item"
   └─ setShowForm(true)
   └─ setEditingBanner(null)

3. User fills form and submits
   └─ handleFormSubmit()
   └─ apiClient.create/updateItem()
   └─ Success: update state, show toast
   └─ Error: show error toast

4. User clicks Delete
   └─ setDeletingId(item.id)
   └─ AlertDialog appears

5. User confirms delete
   └─ apiClient.deleteItem()
   └─ Remove from state array
   └─ Show success toast

6. Pagination
   └─ User clicks Next/Previous
   └─ setPage(newPage)
   └─ useEffect triggers
   └─ fetchItems() called with new page
```

---

## 📞 API Client Pattern

```typescript
// Pattern used for all CMS operations
async getAdminEntity(page = 1, limit = 20, filter?: string) {
  return this.apiInstance.get('/admin/cms/entity', {
    params: { page, limit, filter }
  })
  // Automatically includes:
  // - Authorization: Bearer <token>
  // - Content-Type: application/json
}

async createAdminEntity(data: CreateEntityDto) {
  return this.apiInstance.post('/admin/cms/entity', data)
}

async updateAdminEntity(id: string, data: UpdateEntityDto) {
  return this.apiInstance.patch(`/admin/cms/entity/${id}`, data)
}

async deleteAdminEntity(id: string) {
  return this.apiInstance.delete(`/admin/cms/entity/${id}`)
}

async toggleAdminEntityStatus(id: string) {
  return this.apiInstance.patch(
    `/admin/cms/entity/${id}/toggle-status`
  )
}
```

---

## 🔐 Security Layers

```
Request Flow:
│
1. Frontend (localStorage)
   └─ JWT token stored
   └─ Attached to every request header
   │
2. Axios Interceptor
   └─ Authorization: Bearer <token>
   └─ Content-Type headers
   │
3. Backend Guards
   ├─ JwtAuthGuard: Validates token
   └─ RolesGuard: Checks @Roles('ADMIN')
   │
4. DTOs & Validators
   ├─ @IsString(), @IsNotEmpty()
   ├─ @IsEmail(), @IsUrl()
   ├─ Custom validators
   │
5. Prisma ORM
   ├─ SQL injection prevention
   └─ Type-safe queries
   │
6. Database Constraints
   ├─ UNIQUE on slug
   ├─ NOT NULL on required fields
   └─ Foreign key relationships
```

---

## 📊 Page Performance Timeline

```
User clicks CMS Link
│
├─ 0ms: Navigation
├─ 100ms: CMSLayout renders
├─ 150ms: Sidebar loads
├─ 200ms: Main page component mounts
├─ 250ms: useEffect triggers
├─ 300ms: API request sent
├─ 400ms: Database query executes
├─ 500ms: API response returns
├─ 550ms: setState updates (banners, loading)
├─ 600ms: Component re-renders
├─ 650ms: Table appears with data
├─ 700ms: User sees page

Total: ~700ms first page load
```

---

## 🎯 Usage Scenarios

### Scenario 1: Marketing wants to feature a promotional banner

```
1. Marketing manager logs in as admin
2. Navigates to CMS → Banners
3. Clicks "New Banner"
4. Fills in:
   - Title: "Summer Sale 2024"
   - Image: Uploads/pastes image URL
   - Link: "/products/summer"
5. Clicks "Create Banner"
6. Banner immediately appears on homepage
```

### Scenario 2: SEO team wants to update lift type descriptions

```
1. SEO specialist logs in as admin
2. Navigates to CMS → Lift Types
3. Finds "Passenger Elevator"
4. Clicks Edit (pencil icon)
5. Updates:
   - Description (English & Arabic)
   - SEO fields (meta title, description, keywords)
6. Clicks "Update Lift Type"
7. Changes live on website
```

### Scenario 3: Blog author publishes an article

```
1. Content writer logs in as admin
2. Goes to CMS → Blog Posts
3. Clicks "New Post"
4. Writes:
   - Title (English & Arabic)
   - Excerpt
   - Full content
5. Clicks "Create Post"
6. Post appears as "Draft"
7. When ready, clicks publish icon (book icon)
8. Post goes live with publish date
```

---

## ✅ Testing Scenarios

### Happy Path: Create Banner
```
✓ User navigates to Banners
✓ Clicks "New Banner"
✓ Form appears
✓ Fills all fields correctly
✓ Clicks "Create Banner"
✓ Success toast appears
✓ Banner visible in list
✓ Page shows correct count
```

### Error Path: Invalid Email
```
✓ User tries to create item with invalid email
✓ Frontend validation prevents submit
✓ Backend validation catches if bypassed
✓ 400 Bad Request returned
✓ Error toast displays validation message
✓ User corrects and retries
```

### Delete Path: Confirmation
```
✓ User clicks delete (trash icon)
✓ Confirmation dialog appears
✓ User clicks "Cancel"
✓ Item not deleted
✓ User clicks delete again
✓ Dialog appears again
✓ User clicks "Delete"
✓ Item removed from database
✓ Removed from UI list
✓ Success toast shown
```

---

## 📚 Quick Reference

| Task | Location | Action |
|------|----------|--------|
| View all banners | `/cms/banners` | GET request |
| Create banner | `/cms/banners` | Click "New Banner" |
| Edit banner | `/cms/banners` | Click pencil icon |
| Delete banner | `/cms/banners` | Click trash, confirm |
| Toggle banner | `/cms/banners` | Click eye icon |
| View lift types | `/cms/lift-types` | GET request |
| Auto-generate slug | Form | Click "Generate" button |
| Preview image | Form | Paste URL, see preview |
| Publish blog post | `/cms/blog` | Click book icon |
| Hide client | `/cms/clients` | Click eye icon |

---

This visual reference should help understand the CMS system structure and workflows!
