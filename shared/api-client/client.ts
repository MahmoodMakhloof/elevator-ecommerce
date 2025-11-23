import axios, { AxiosError, AxiosInstance } from "axios";
import { ApiError } from "../types/index.js";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        "Content-Type": "application/json",
      },
    });

    // Request interceptor to add auth token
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

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (error.response?.status === 401) {
          // Unauthorized - clear token and redirect to login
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

  async register(data: {
    name: string;
    email: string;
    password: string;
    phone: string;
  }) {
    const response = await this.client.post("/auth/register", data);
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

  async getCurrentUser() {
    const response = await this.client.get("/auth/me");
    return response.data;
  }

  // Product methods
  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    traderId?: string;
    minPrice?: number;
    maxPrice?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
    isFeatured?: boolean;
    isActive?: boolean;
  }) {
    const response = await this.client.get("/products", { params });
    return response.data;
  }

  async getProduct(id: string) {
    const response = await this.client.get(`/products/${id}`);
    return response.data;
  }

  async createProduct(data: FormData | Record<string, unknown>) {
    const response = await this.client.post("/products", data, {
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
    const response = await this.client.patch(`/products/${id}`, data, {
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
    const response = await this.client.delete(`/products/${id}`);
    return response.data;
  }

  // Category methods
  async getCategories() {
    const response = await this.client.get("/categories");
    return response.data;
  }

  async getCategory(id: string) {
    const response = await this.client.get(`/categories/${id}`);
    return response.data;
  }

  async createCategory(data: {
    name: string;
    slug: string;
    nameAr?: string;
    description?: string;
    descriptionAr?: string;
    image?: string;
    parentId?: string;
    order?: number;
  }) {
    const response = await this.client.post(`/categories`, data);
    return response.data;
  }

  async updateCategory(
    id: string,
    data: { name?: string; description?: string }
  ) {
    const response = await this.client.patch(`/categories/${id}`, data);
    return response.data;
  }

  async deleteCategory(id: string) {
    const response = await this.client.delete(`/categories/${id}`);
    return response.data;
  }

  // Trader methods
  async getTraders() {
    const response = await this.client.get("/traders");
    return response.data;
  }

  async getTrader(id: string) {
    const response = await this.client.get(`/traders/${id}`);
    return response.data;
  }

  async getTraderBySlug(slug: string) {
    const response = await this.client.get(`/traders/slug/${slug}`);
    return response.data;
  }

  async getMyTraderProfile() {
    const response = await this.client.get("/traders/me");
    return response.data;
  }

  // Order methods
  async createOrder(data: {
    items: Array<{ productId: string; quantity: number }>;
    paymentMethod: string;
    shippingCost?: number;
    shippingAddress: Record<string, unknown>;
    billingAddress?: Record<string, unknown>;
    notes?: string;
  }) {
    const response = await this.client.post("/orders", data);
    return response.data;
  }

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

  // Review methods
  async createReview(data: {
    productId: string;
    rating: number;
    comment?: string;
  }) {
    const response = await this.client.post("/reviews", data);
    return response.data;
  }

  // Favorite methods
  async getFavorites() {
    const response = await this.client.get("/favorites");
    return response.data;
  }

  async addFavorite(productId: string) {
    const response = await this.client.post(`/favorites/${productId}`);
    return response.data;
  }

  async removeFavorite(productId: string) {
    const response = await this.client.delete(`/favorites/${productId}`);
    return response.data;
  }

  // Upload methods
  async uploadImage(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post("/upload/image", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  }

  // Admin methods
  async getAdminStats() {
    const response = await this.client.get("/admin/stats");
    return response.data;
  }

  // Analytics
  async getAdminAnalytics() {
    const response = await this.client.get("/admin/analytics");
    return response.data;
  }

  // Support / Tickets
  async createTicket(data: {
    title: string;
    message: string;
    category?: string;
    attachments?: string;
  }) {
    const response = await this.client.post("/support/tickets", data);
    return response.data;
  }

  async getTickets() {
    const response = await this.client.get("/support/tickets");
    return response.data;
  }

  async getTicket(id: string) {
    const response = await this.client.get(`/support/tickets/${id}`);
    return response.data;
  }

  async updateTicketStatus(id: string, status: string) {
    const response = await this.client.patch(`/support/tickets/${id}/status`, {
      status,
    });
    return response.data;
  }

  // Payments
  async createPaymentIntent(data: {
    amount: number;
    currency?: string;
    orderId?: string;
  }) {
    const response = await this.client.post("/payments/create-intent", data);
    return response.data;
  }

  // Admin - Webhook Events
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
}

export const apiClient = new ApiClient();

