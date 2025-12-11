import axios, { AxiosError, AxiosInstance } from "axios";
import { ApiError } from "../types/index";
import https from "https";

// Use server-side API_URL for SSR, fallback to client-side NEXT_PUBLIC_API_URL
const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    // Create https agent that accepts self-signed certificates
    const httpsAgent = new https.Agent({
      rejectUnauthorized: false,
    });

    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        "Content-Type": "application/json",
      },
      httpsAgent,
    });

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

  async getWebhookEvents(params?: {
    provider?: string;
    orderId?: string;
    limit?: number;
  }) {
    const response = await this.client.get("/admin/webhook-events", {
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
    }
  ) {
    const response = await this.client.patch(`/items/${id}`, data);
    return response.data;
  }

  async deleteItem(id: string) {
    const response = await this.client.delete(`/items/${id}`);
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
}

export const apiClient = new ApiClient();
