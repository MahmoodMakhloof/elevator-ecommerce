import axios, { AxiosError, AxiosInstance } from "axios";
import { ApiError } from "../types/index";

// Use server-side API_URL for SSR, fallback to client-side NEXT_PUBLIC_API_URL
const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    // Create axios config
    const axiosConfig: any = {
      baseURL: API_URL,
      headers: {
        "Content-Type": "application/json",
      },
    };

    // Only add https agent in Node.js environment (server-side)
    if (typeof window === "undefined") {
      const https = require("https");
      axiosConfig.httpsAgent = new https.Agent({
        rejectUnauthorized: false,
      });
    }

    this.client = axios.create(axiosConfig);

    this.client.interceptors.request.use(
      (config) => {
        if (typeof window !== "undefined") {
          const token = localStorage.getItem("token");
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (error.response?.status === 401) {
          if (typeof window !== "undefined") {
            localStorage.removeItem("token");
            window.location.href = "/login";
          }
        }
        return Promise.reject(error);
      }
    );
  }

  // Auth methods
  async login(data: { email: string; password: string }) {
    const response = await this.client.post("/auth/login", data);
    return response.data;
  }

  async getCurrentUser() {
    const response = await this.client.get("/auth/me");
    return response.data;
  }

  // Admin methods
  async getAdminStats() {
    const response = await this.client.get("/admin/stats");
    return response.data;
  }

  async getAdminAnalytics() {
    const response = await this.client.get("/admin/analytics");
    return response.data;
  }

  async getLedgerEntries(params?: {
    userId?: string;
    orderId?: string;
    entryType?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const response = await this.client.get("/admin/ledger/entries", {
      params,
    });
    return response.data;
  }

  // Financial methods
  async getTradersBalances() {
    const response = await this.client.get("/admin/financial/traders");
    return response.data;
  }

  async getTraderBalanceDetails(traderId: string) {
    const response = await this.client.get(`/admin/financial/traders/${traderId}`);
    return response.data;
  }

  async getTraderBalanceBreakdown(traderId: string) {
    const response = await this.client.get(`/admin/financial/traders/${traderId}/breakdown`);
    return response.data;
  }

  async getTraderBalanceBreakdownUnified(traderId: string) {
    const response = await this.client.get(`/admin/financial/traders/${traderId}/breakdown-unified`);
    return response.data;
  }

  async getOrderFinancialDetails(orderId: string) {
    const response = await this.client.get(`/admin/financial/orders/${orderId}`);
    return response.data;
  }

  async getUserLedgerBalance(userId: string) {
    const response = await this.client.get(`/admin/ledger/user/${userId}/balance`);
    return response.data;
  }

  async getLedgerAnalytics(params?: {
    startDate?: string;
    endDate?: string;
  }) {
    const response = await this.client.get("/admin/ledger/analytics", {
      params,
    });
    return response.data;
  }

  async getAdminPricingSettings() {
    const response = await this.client.get("/admin/settings/pricing");
    return response.data;
  }

  async updateAdminPricingSettings(data: {
    commissionRate?: number;
    commissionMaxCap?: number;
    minimumMarginRate?: number;
    platformCommissionRate?: number;
  }) {
    const response = await this.client.patch("/admin/settings/pricing", data);
    return response.data;
  }

  async getSystemSettings() {
    const response = await this.client.get("/admin/settings");
    return response.data;
  }

  async updateSystemSettings(settings: Array<{ key: string; value: string }>) {
    const response = await this.client.patch("/admin/settings", settings);
    return response.data;
  }

  // Company settings (CMS)
  async getCompanySettings(keys?: string[]) {
    const url = keys && keys.length > 0 ? `/cms/settings/keys?keys=${encodeURIComponent(keys.join(','))}` : "/cms/settings/all";
    const response = await this.client.get(url);
    return response.data as Array<{ key: string; value: string }>;
  }

  async setCompanySettings(settings: Array<{ key: string; value: string }>) {
    const response = await this.client.post("/cms/settings/batch", settings);
    return response.data;
  }

  // Hero section
  async getHeroSection() {
    const response = await this.client.get("/cms/settings/hero/section");
    return response.data;
  }

  async updateHeroSection(data: { slogan?: string; description?: string; bannerImage?: string; ctaText?: string; ctaUrl?: string; isActive?: boolean; }) {
    const response = await this.client.patch("/cms/settings/hero/section", data);
    return response.data;
  }

  // Traders methods
  async getTraders() {
    const response = await this.client.get("/traders/admin/all");
    return response.data;
  }

  async getTrader(id: string) {
    const response = await this.client.get(`/traders/${id}`);
    return response.data;
  }

  async registerTrader(data: {
    name: string;
    email: string;
    password: string;
    phone: string;
    companyName: string;
    description?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
  }) {
    const response = await this.client.post("/auth/register-trader", data);
    return response.data;
  }

  async updateTrader(
    id: string,
    data: {
      companyName?: string;
      description?: string;
      descriptionAr?: string;
      commercialRecord?: string;
      taxId?: string;
      address?: string;
      city?: string;
      governorate?: string;
      phone?: string;
      logo?: string;
      isActive?: boolean;
    }
  ) {
    const response = await this.client.patch(`/traders/admin/${id}`, data);
    return response.data;
  }

  async deleteTrader(id: string) {
    const response = await this.client.delete(`/traders/admin/${id}`);
    return response.data;
  }

  // Products methods
  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    traderId?: string;
    isActive?: boolean;
  }) {
    const response = await this.client.get("/items", { params });
    return response.data;
  }

  async getProduct(id: string) {
    const response = await this.client.get(`/items/${id}`);
    return response.data;
  }

  async createProduct(data: FormData | Record<string, unknown>) {
    const response = await this.client.post("/items", data, {
      headers:
        data instanceof FormData
          ? {
              "Content-Type": "multipart/form-data",
            }
          : {
              "Content-Type": "application/json",
            },
    });
    return response.data;
  }

  async updateProduct(
    id: string,
    data: FormData | Partial<Record<string, unknown>>
  ) {
    const response = await this.client.patch(`/items/${id}`, data, {
      headers:
        data instanceof FormData
          ? {
              "Content-Type": "multipart/form-data",
            }
          : {
              "Content-Type": "application/json",
            },
    });
    return response.data;
  }

  async deleteProduct(id: string) {
    const response = await this.client.delete(`/items/${id}`);
    return response.data;
  }

  // Orders methods
  async getOrders() {
    const response = await this.client.get("/orders");
    return response.data;
  }

  async getOrder(id: string) {
    const response = await this.client.get(`/orders/${id}`);
    return response.data;
  }

  async updateOrderStatus(id: string, status: string) {
    const response = await this.client.patch(`/orders/${id}/status`, {
      status,
    });
    return response.data;
  }

  // SubOrder methods (new system)
  async getSubOrdersByOrder(orderId: string) {
    try {
      const response = await this.client.get(`/sub-orders/order/${orderId}`);
      return response.data;
    } catch (error: any) {
      // If endpoint returns 500 (e.g., Prisma client not regenerated), return empty array
      if (error.response?.status === 500) {
        console.warn("SubOrders endpoint returned 500, returning empty array. Prisma client may need regeneration.");
        return [];
      }
      throw error;
    }
  }

  async getSubOrder(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}`);
    return response.data;
  }

  async getAvailableTradersForSubOrder(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}/available-traders`);
    return response.data;
  }

  async assignSubOrder(subOrderId: string, traderId: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/assign`, {
      traderId,
    });
    return response.data;
  }

  async rescheduleFailedDelivery(subOrderId: string, notes?: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/reschedule`, {
      notes,
    });
    return response.data;
  }

  // Legacy methods (for backward compatibility - but will need to be updated)
  async getOrderAssignments(orderId: string) {
    // Return SubOrders instead of assignments
    return this.getSubOrdersByOrder(orderId);
  }

  async manuallyAssignTrader(orderId: string, itemId: string, traderId: string) {
    // This endpoint is deprecated - use assignSubOrder instead
    // Keeping for backward compatibility but should be updated
    const response = await this.client.post(`/orders/${orderId}/assignments/manual`, {
      itemId,
      traderId,
    });
    return response.data;
  }

  async getAvailableTradersForItem(itemId: string, quantity: number = 1) {
    // This is item-level, but now we work with SubOrders
    // Keeping for backward compatibility but should be updated
    const response = await this.client.get(`/orders/items/${itemId}/available-traders?quantity=${quantity}`);
    return response.data;
  }

  // Categories methods
  async getCategories(includeChildren: boolean = true) {
    const endpoint = includeChildren ? "/categories" : "/categories/flat";
    const response = await this.client.get(endpoint);
    return response.data;
  }

  async getParentCategories() {
    const response = await this.client.get("/categories/parents");
    return response.data;
  }

  async getCategory(id: string) {
    const response = await this.client.get(`/categories/${id}`);
    return response.data;
  }

  async createCategory(data: {
    name: string;
    nameAr?: string;
    slug: string;
    description?: string;
    descriptionAr?: string;
    image?: string;
    parentId?: string;
    order?: number;
  }) {
    const response = await this.client.post("/categories", data);
    return response.data;
  }

  async updateCategory(id: string, data: Partial<Record<string, unknown>>) {
    const response = await this.client.patch(`/categories/${id}`, data);
    return response.data;
  }

  async deleteCategory(id: string) {
    const response = await this.client.delete(`/categories/${id}`);
    return response.data;
  }

  // Users methods
  async getUsers() {
    // Note: This endpoint might need to be added to backend
    const response = await this.client.get("/users");
    return response.data;
  }

  async getUser(id: string) {
    // Note: This endpoint might need to be added to backend
    const response = await this.client.get(`/users/${id}`);
    return response.data;
  }

  async updateUser(id: string, data: { isActive?: boolean; role?: string }) {
    // Note: This endpoint might need to be added to backend
    const response = await this.client.patch(`/users/${id}`, data);
    return response.data;
  }

  // Support tickets methods
  async getSupportTickets() {
    const response = await this.client.get("/support/tickets");
    return response.data;
  }

  async getSupportTicket(id: string) {
    const response = await this.client.get(`/support/tickets/${id}`);
    return response.data;
  }

  async updateTicketStatus(id: string, status: string) {
    const response = await this.client.patch(`/support/tickets/${id}/status`, {
      status,
    });
    return response.data;
  }

  // Notifications methods
  async getNotifications(unreadOnly?: boolean) {
    const params = unreadOnly ? { unreadOnly: "true" } : {};
    const response = await this.client.get("/notifications", { params });
    return response.data;
  }

  async getUnreadNotificationsCount() {
    const response = await this.client.get("/notifications/unread-count");
    return response.data;
  }

  async markNotificationAsRead(id: string) {
    const response = await this.client.patch(`/notifications/${id}/read`);
    return response.data;
  }

  async markAllNotificationsAsRead() {
    const response = await this.client.patch("/notifications/mark-all-read");
    return response.data;
  }

  // Activity Logs methods
  async getActivityLogs(params?: {
    type?: string;
    entityType?: string;
    entityId?: string;
    limit?: number;
    offset?: number;
  }) {
    const response = await this.client.get("/activity-logs", { params });
    return response.data;
  }

  // Upload methods
  async uploadImage(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post("/upload/image", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  // Banner methods
  async getBanners(activeOnly?: boolean) {
    const response = await this.client.get("/banners", {
      params: activeOnly ? { activeOnly: true } : {},
    });
    return response.data;
  }

  async getBanner(id: string) {
    const response = await this.client.get(`/banners/${id}`);
    return response.data;
  }

  async createBanner(data: {
    title: string;
    titleAr?: string;
    description?: string;
    descriptionAr?: string;
    image: string;
    link?: string;
    order?: number;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/banners", data);
    return response.data;
  }

  async updateBanner(
    id: string,
    data: {
      title?: string;
      titleAr?: string;
      description?: string;
      descriptionAr?: string;
      image?: string;
      link?: string;
      order?: number;
      isActive?: boolean;
    }
  ) {
    const response = await this.client.patch(`/banners/${id}`, data);
    return response.data;
  }

  async deleteBanner(id: string) {
    const response = await this.client.delete(`/banners/${id}`);
    return response.data;
  }

  // BOM Patterns methods
  async getBomPatterns() {
    const response = await this.client.get("/bom-patterns");
    return response.data;
  }

  async getBomPattern(id: string) {
    const response = await this.client.get(`/bom-patterns/${id}`);
    return response.data;
  }

  async createBomPattern(data: {
    name: string;
    description?: string;
    isActive?: boolean;
    priority?: number;
    items?: Array<{
      bomCategory: string;
      productRole: string;
      quantityFormula: string;
      unit: string;
      requiredAttributes?: Record<string, any>;
      categoryId?: string;
    }>;
  }) {
    const response = await this.client.post("/bom-patterns", data);
    return response.data;
  }

  async updateBomPattern(
    id: string,
    data: {
      name: string;
      description?: string;
      isActive?: boolean;
      priority?: number;
      items?: Array<{
        bomCategory: string;
        productRole: string;
        quantityFormula: string;
        unit: string;
        requiredAttributes?: Record<string, any>;
        categoryId?: string;
      }>;
    }
  ) {
    const response = await this.client.patch(`/bom-patterns/${id}`, data);
    return response.data;
  }

  async deleteBomPattern(id: string) {
    const response = await this.client.delete(`/bom-patterns/${id}`);
    return response.data;
  }

  // Items methods (Admin only)
  async getItems() {
    const response = await this.client.get("/items");
    return response.data;
  }

  async getItem(id: string) {
    const response = await this.client.get(`/items/${id}`);
    return response.data;
  }

  async createItem(data: {
    name: string;
    nameAr?: string;
    description?: string;
    descriptionAr?: string;
    categoryId: string;
    brand?: string;
    specifications?: Record<string, any>;
    images?: string[];
    length?: number;
    width?: number;
    height?: number;
    weight?: number;
  }) {
    const response = await this.client.post("/items", data);
    return response.data;
  }

  async updateItem(
    id: string,
    data: {
      name?: string;
      nameAr?: string;
      description?: string;
      descriptionAr?: string;
      categoryId?: string;
      brand?: string;
      specifications?: Record<string, any>;
      images?: string[];
      length?: number;
      width?: number;
      height?: number;
      weight?: number;
    }
  ) {
    const response = await this.client.patch(`/items/${id}`, data);
    return response.data;
  }

  async deleteItem(id: string) {
    const response = await this.client.delete(`/items/${id}`);
    return response.data;
  }

  // Stock management methods
  async getStockSummary(params?: {
    search?: string;
    categoryId?: string;
    status?: 'EMPTY' | 'LOW' | 'OK';
  }) {
    const response = await this.client.get("/admin/stock", { params });
    return response.data;
  }

  async updateItemMinStock(itemId: string, minStock: number) {
    const response = await this.client.patch(`/items/${itemId}/min-stock`, {
      minStock,
    });
    return response.data;
  }

  // Sections methods
  async getSections(countryId?: string) {
    const params = countryId ? { countryId } : {};
    const response = await this.client.get("/sections", { params });
    return response.data;
  }

  async getSection(id: string) {
    const response = await this.client.get(`/sections/${id}`);
    return response.data;
  }

  async createSection(data: {
    name: string;
    nameAr?: string;
    countryId: string;
    latitude: number;
    longitude: number;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/sections", data);
    return response.data;
  }

  async updateSection(id: string, data: {
    name?: string;
    nameAr?: string;
    countryId?: string;
    latitude?: number;
    longitude?: number;
    isActive?: boolean;
  }) {
    const response = await this.client.patch(`/sections/${id}`, data);
    return response.data;
  }

  async deleteSection(id: string) {
    const response = await this.client.delete(`/sections/${id}`);
    return response.data;
  }

  async getCountries() {
    const response = await this.client.get("/sections/countries/all");
    return response.data;
  }

  // Payment methods
  async getPayments() {
    const response = await this.client.get("/payments");
    return response.data;
  }

  async getPayment(id: string) {
    const response = await this.client.get(`/payments/${id}`);
    return response.data;
  }

  async getPaymentAnalytics(days: number = 30) {
    const response = await this.client.get(`/payments/analytics?days=${days}`);
    return response.data;
  }

  // Invoice methods
  async getInvoices() {
    const response = await this.client.get("/invoices");
    return response.data;
  }

  async getInvoice(id: string) {
    const response = await this.client.get(`/invoices/${id}`);
    return response.data;
  }

  async getInvoiceHTML(id: string) {
    const response = await this.client.get(`/invoices/${id}/html`);
    return response.data;
  }

  // CMS Admin Methods - Banners
  async getAdminBanners(page: number = 1, limit: number = 20, isActive?: boolean) {
    const params: any = { page, limit };
    if (isActive !== undefined) params.isActive = isActive;
    const response = await this.client.get("/cms/banners", { params });
    return response.data;
  }

  async getAdminBanner(id: string) {
    const response = await this.client.get(`/cms/banners/${id}`);
    return response.data;
  }

  async createAdminBanner(data: {
    title: string;
    titleAr?: string;
    description?: string;
    descriptionAr?: string;
    image: string;
    link?: string;
    order?: number;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/cms/banners", data);
    return response.data;
  }

  async updateAdminBanner(
    id: string,
    data: {
      title?: string;
      titleAr?: string;
      description?: string;
      descriptionAr?: string;
      image?: string;
      link?: string;
      order?: number;
      isActive?: boolean;
    }
  ) {
    const response = await this.client.patch(`/cms/banners/${id}`, data);
    return response.data;
  }

  async deleteAdminBanner(id: string) {
    const response = await this.client.delete(`/cms/banners/${id}`);
    return response.data;
  }

  async toggleAdminBannerStatus(id: string) {
    const response = await this.client.patch(`/cms/banners/${id}/toggle-status`);
    return response.data;
  }

  async reorderAdminBanner(id: string, newOrder: number) {
    const response = await this.client.patch(`/cms/banners/${id}/reorder`, {
      newOrder,
    });
    return response.data;
  }

  // CMS Admin Methods - Lift Types
  async getAdminLiftTypes(page: number = 1, limit: number = 20, isActive?: boolean) {
    const params: any = { page, limit };
    if (isActive !== undefined) params.isActive = isActive;
    const response = await this.client.get("/cms/lift-types", { params });
    return response.data;
  }

  async getAdminLiftType(id: string) {
    const response = await this.client.get(`/cms/lift-types/${id}`);
    return response.data;
  }

  async createAdminLiftType(data: {
    title: string;
    slug: string;
    description: string;
    shortDescription?: string;
    icon?: string;
    image?: string;
    order?: number;
    isActive?: boolean;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string;
    seoImage?: string;
  }) {
    const response = await this.client.post("/cms/lift-types", data);
    return response.data;
  }

  async updateAdminLiftType(
    id: string,
    data: {
      title?: string;
      slug?: string;
      description?: string;
      shortDescription?: string;
      icon?: string;
      image?: string;
      order?: number;
      isActive?: boolean;
      seoTitle?: string;
      seoDescription?: string;
      seoKeywords?: string;
      seoImage?: string;
    }
  ) {
    const response = await this.client.patch(`/cms/lift-types/${id}`, data);
    return response.data;
  }

  async deleteAdminLiftType(id: string) {
    const response = await this.client.delete(`/cms/lift-types/${id}`);
    return response.data;
  }

  async toggleAdminLiftTypeStatus(id: string) {
    const response = await this.client.patch(`/cms/lift-types/${id}/toggle-status`);
    return response.data;
  }

  // CMS Admin Methods - Portfolio
  async getAdminPortfolio(page: number = 1, limit: number = 20, isActive?: boolean) {
    const params: any = { page, limit };
    if (isActive !== undefined) params.isActive = isActive;
    const response = await this.client.get("/cms/portfolio", { params });
    return response.data;
  }

  async getAdminPortfolioProject(id: string) {
    const response = await this.client.get(`/cms/portfolio/${id}`);
    return response.data;
  }

  async createAdminPortfolioProject(data: {
    title: string;
    slug: string;
    description: string;
    shortDescription?: string;
    location?: string;
    image?: string;
    gallery?: string[] | Record<string, unknown>;
    elevatorType?: string;
    details?: Record<string, unknown>;
    order?: number;
    isActive?: boolean;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string;
    seoImage?: string;
  }) {
    const response = await this.client.post("/cms/portfolio", data);
    return response.data;
  }

  async updateAdminPortfolioProject(
    id: string,
    data: {
      title?: string;
      slug?: string;
      description?: string;
      shortDescription?: string;
      location?: string;
      image?: string;
      gallery?: string[] | Record<string, unknown>;
      elevatorType?: string;
      details?: Record<string, unknown>;
      order?: number;
      isActive?: boolean;
      seoTitle?: string;
      seoDescription?: string;
      seoKeywords?: string;
      seoImage?: string;
    }
  ) {
    const response = await this.client.patch(`/cms/portfolio/${id}`, data);
    return response.data;
  }

  async deleteAdminPortfolioProject(id: string) {
    const response = await this.client.delete(`/cms/portfolio/${id}`);
    return response.data;
  }

  async toggleAdminPortfolioStatus(id: string) {
    const response = await this.client.patch(`/cms/portfolio/${id}/toggle-status`);
    return response.data;
  }

  // CMS Admin Methods - Blog
  async getAdminBlogPosts(page: number = 1, limit: number = 20, published?: boolean) {
    const params: any = { page, limit };
    if (published !== undefined) params.published = published;
    const response = await this.client.get("/cms/blog", { params });
    return response.data;
  }

  async getAdminBlogPost(id: string) {
    const response = await this.client.get(`/cms/blog/${id}`);
    return response.data;
  }

  async createAdminBlogPost(data: {
    title: string;
    slug: string;
    content: string;
    excerpt?: string;
    featuredImage?: string;
    author?: string;
    tags?: string[];
    published?: boolean;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string;
  }) {
    const response = await this.client.post("/cms/blog", data);
    return response.data;
  }

  async updateAdminBlogPost(
    id: string,
    data: {
      title?: string;
      slug?: string;
      content?: string;
      excerpt?: string;
      featuredImage?: string;
      author?: string;
      tags?: string[];
      published?: boolean;
      seoTitle?: string;
      seoDescription?: string;
      seoKeywords?: string;
    }
  ) {
    const response = await this.client.patch(`/cms/blog/${id}`, data);
    return response.data;
  }

  async deleteAdminBlogPost(id: string) {
    const response = await this.client.delete(`/cms/blog/${id}`);
    return response.data;
  }

  async publishAdminBlogPost(id: string) {
    const response = await this.client.patch(`/cms/blog/${id}/publish`);
    return response.data;
  }

  async unpublishAdminBlogPost(id: string) {
    const response = await this.client.patch(`/cms/blog/${id}/unpublish`);
    return response.data;
  }

  // CMS Admin Methods - Clients
  async getAdminClients(page: number = 1, limit: number = 20, isActive?: boolean) {
    const params: any = { page, limit };
    if (isActive !== undefined) params.isActive = isActive;
    const response = await this.client.get("/cms/clients", { params });
    return response.data;
  }

  async getAdminClient(id: string) {
    const response = await this.client.get(`/cms/clients/${id}`);
    return response.data;
  }

  async createAdminClient(data: {
    name: string;
    logo?: string;
    website?: string;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/cms/clients", data);
    return response.data;
  }

  async updateAdminClient(
    id: string,
    data: {
      name?: string;
      logo?: string;
      website?: string;
      isActive?: boolean;
    }
  ) {
    const response = await this.client.patch(`/cms/clients/${id}`, data);
    return response.data;
  }

  async deleteAdminClient(id: string) {
    const response = await this.client.delete(`/cms/clients/${id}`);
    return response.data;
  }

  async toggleAdminClientStatus(id: string) {
    const response = await this.client.patch(`/cms/clients/${id}/toggle-status`);
    return response.data;
  }

  // CMS Admin Methods - Services
  async getAdminServices(page: number = 1, limit: number = 20, isActive?: boolean) {
    const params: any = { skip: (page - 1) * limit, take: limit };
    if (isActive !== undefined) params.isActive = isActive;
    const response = await this.client.get("/cms/services", { params });
    return response.data;
  }

  async getAdminService(id: string) {
    const response = await this.client.get(`/cms/services/${id}`);
    return response.data;
  }

  async createAdminService(data: {
    title: string;
    slug?: string;
    description: string;
    shortDescription?: string;
    icon?: string;
    image?: string;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/cms/services", data);
    return response.data;
  }

  async updateAdminService(
    id: string,
    data: {
      title?: string;
      slug?: string;
      description?: string;
      shortDescription?: string;
      icon?: string;
      image?: string;
      isActive?: boolean;
    }
  ) {
    const response = await this.client.patch(`/cms/services/${id}`, data);
    return response.data;
  }

  async deleteAdminService(id: string) {
    const response = await this.client.delete(`/cms/services/${id}`);
    return response.data;
  }

  async toggleAdminServiceStatus(id: string) {
    const response = await this.client.patch(`/cms/services/${id}/toggle-status`);
    return response.data;
  }

  // Returns methods
  async getAllReturns(filters?: {
    status?: string;
    traderId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const params: any = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.traderId) params.traderId = filters.traderId;
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;
    const response = await this.client.get("/returns/admin/all", { params });
    return response.data;
  }

  async getReturnsAnalytics(params?: {
    days?: number;
    startDate?: string;
    endDate?: string;
  }) {
    const queryParams: any = {};
    if (params?.days) queryParams.days = params.days.toString();
    if (params?.startDate) queryParams.startDate = params.startDate;
    if (params?.endDate) queryParams.endDate = params.endDate;
    const response = await this.client.get("/returns/admin/analytics", {
      params: queryParams,
    });
    return response.data;
  }

  async getReturn(id: string) {
    const response = await this.client.get(`/returns/${id}`);
    return response.data;
  }

  // Trader Payout methods
  async getTraderBalance(traderId: string) {
    const response = await this.client.get(`/payments/traders/${traderId}/balance`);
    return response.data;
  }

  async getTraderPayouts(traderId: string) {
    const response = await this.client.get(`/payments/traders/${traderId}/payouts`);
    return response.data;
  }

  async createPayout(traderId: string, data: {
    amount: number;
    receiptImage?: string;
    notes?: string;
  }) {
    const response = await this.client.post(`/payments/traders/${traderId}/payouts`, data);
    return response.data;
  }

  async requestPayout(traderId: string, data: {
    amount: number;
    notes?: string;
  }) {
    const response = await this.client.post(`/payments/traders/${traderId}/payouts/request`, data);
    return response.data;
  }

  async confirmPayout(paymentId: string) {
    const response = await this.client.post(`/payments/payouts/${paymentId}/confirm`);
    return response.data;
  }

  async uploadReceipt(paymentId: string, file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post(`/payments/payouts/${paymentId}/upload-receipt`, formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  async getPendingPayouts() {
    const response = await this.client.get("/payments/payouts/pending");
    return response.data;
  }

  async getPayoutStatistics() {
    const response = await this.client.get("/payments/payouts/statistics");
    return response.data;
  }

  async getPayoutInvoice(paymentId: string) {
    const response = await this.client.get(`/payments/payouts/${paymentId}/invoice`);
    return response.data;
  }

  // Commission Records methods
  async getCommissionRecords(params?: {
    traderId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const response = await this.client.get(`/admin/commissions/records`, { params });
    return response.data;
  }

  async getCommissionRecord(id: string) {
    const response = await this.client.get(`/admin/commissions/records/${id}`);
    return response.data;
  }

  // Commission Invoice methods
  async generateCommissionInvoiceForTrader(traderId: string) {
    const response = await this.client.post(`/admin/commissions/invoices/generate-for-trader/${traderId}`);
    return response.data;
  }

  async generateCommissionInvoicesForAll() {
    const response = await this.client.post(`/admin/commissions/invoices/generate-for-all`);
    return response.data;
  }

  async checkTraderHasAccruedCommissions(traderId: string) {
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/has-accrued`);
    return response.data;
  }

  async getCommissionInvoices(params?: {
    traderId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const response = await this.client.get(`/admin/commissions/invoices`, { params });
    return response.data;
  }

  async getCommissionInvoiceHTML(invoiceId: string) {
    const response = await this.client.get(`/admin/commissions/invoices/${invoiceId}/html`, {
      responseType: 'text',
    });
    return response.data;
  }

  async markCommissionInvoicePaid(invoiceId: string, data: {
    paymentDate?: string;
    receiptUrl?: string;
  }) {
    const response = await this.client.patch(`/admin/commissions/invoices/${invoiceId}/mark-paid`, data);
    return response.data;
  }

  async getTraderLedger(traderId: string, params?: {
    year?: number;
    month?: number;
  }) {
    const queryParams: any = {};
    if (params?.year !== undefined) queryParams.year = params.year;
    if (params?.month !== undefined) queryParams.month = params.month;
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger`, {
      params: queryParams,
    });
    return response.data;
  }

  async getTraderLedgerEntries(traderId: string, params?: {
    page?: number;
    limit?: number;
  }) {
    const queryParams: any = {};
    if (params?.page !== undefined) queryParams.page = params.page;
    if (params?.limit !== undefined) queryParams.limit = params.limit;
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger-entries`, {
      params: queryParams,
    });
    return response.data;
  }

  async exportLedgerEntries(traderId: string, startDate?: string, endDate?: string): Promise<Blob> {
    const queryParams: any = {};
    if (startDate) queryParams.startDate = startDate;
    if (endDate) queryParams.endDate = endDate;
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger-entries/export`, {
      params: queryParams,
      responseType: 'blob',
    });
    return response.data;
  }

  async verifyLedgerBalance(traderId: string) {
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger/verify`);
    return response.data;
  }

  async getTraderCommissionBalance(traderId: string) {
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/balance`);
    return response.data;
  }

  // Financial Transfer methods
  async createPayoutTransfer(data: {
    traderId: string;
    amount: number;
    currency?: string;
    method: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
    referenceNote?: string;
    file: File; // File object instead of attachmentUrl
    invoiceIds?: string[];
  }) {
    const formData = new FormData();
    formData.append("traderId", data.traderId);
    formData.append("amount", data.amount.toString());
    if (data.currency) formData.append("currency", data.currency);
    formData.append("method", data.method);
    if (data.referenceNote) formData.append("referenceNote", data.referenceNote);
    if (data.invoiceIds && data.invoiceIds.length > 0) {
      formData.append("invoiceIds", data.invoiceIds.join(","));
    }
    formData.append("file", data.file);

    const response = await this.client.post("/financial-transfers/payout", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  }

  async createPayinTransfer(data: {
    traderId?: string; // Optional for Admin, required for Trader
    amount: number;
    currency?: string;
    method: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
    referenceNote?: string;
    file: File; // File object instead of attachmentUrl
    invoiceIds?: string[];
  }) {
    const formData = new FormData();
    if (data.traderId) formData.append("traderId", data.traderId);
    formData.append("amount", data.amount.toString());
    if (data.currency) formData.append("currency", data.currency);
    formData.append("method", data.method);
    if (data.referenceNote) formData.append("referenceNote", data.referenceNote);
    if (data.invoiceIds && data.invoiceIds.length > 0) {
      formData.append("invoiceIds", data.invoiceIds.join(","));
    }
    formData.append("file", data.file);

    const response = await this.client.post("/financial-transfers/payin", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  }

  async getTransfer(transferId: string) {
    const response = await this.client.get(`/financial-transfers/${transferId}`);
    return response.data;
  }

  async confirmTransfer(transferId: string, notes?: string) {
    const response = await this.client.post(`/financial-transfers/${transferId}/confirm`, { notes });
    return response.data;
  }

  async rejectTransfer(transferId: string, rejectionReason: string) {
    const response = await this.client.post(`/financial-transfers/${transferId}/reject`, { rejectionReason });
    return response.data;
  }

  async getTraderTransfers(traderId: string, filters?: {
    direction?: "PAYOUT" | "PAYIN";
    status?: "PENDING_CONFIRMATION" | "CONFIRMED" | "REJECTED";
  }) {
    const params: any = {};
    if (filters?.direction) params.direction = filters.direction;
    if (filters?.status) params.status = filters.status;
    const response = await this.client.get(`/financial-transfers/traders/${traderId}/transfers`, { params });
    return response.data;
  }

  async getPendingTransfers() {
    const response = await this.client.get("/financial-transfers/pending");
    return response.data;
  }

  async uploadTransferAttachment(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post("/upload/image", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  // Generic HTTP methods for flexibility
  async get(url: string, config?: any) {
    const response = await this.client.get(url, config);
    return response.data;
  }

  async post(url: string, data?: any, config?: any) {
    const response = await this.client.post(url, data, config);
    return response.data;
  }

  async patch(url: string, data?: any, config?: any) {
    const response = await this.client.patch(url, data, config);
    return response.data;
  }

  async delete(url: string, config?: any) {
    const response = await this.client.delete(url, config);
    return response.data;
  }
}

export const apiClient = new ApiClient();

