import axios, { AxiosError, AxiosInstance } from "axios";
import { ApiError } from "../types/index";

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

  async login(data: { email: string; password: string }) {
    const response = await this.client.post("/auth/login", data);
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

  async getCategories(includeChildren: boolean = true) {
    const endpoint = includeChildren ? "/categories" : "/categories/flat";
    const response = await this.client.get(endpoint);
    return response.data;
  }

  async getParentCategories() {
    const response = await this.client.get("/categories/parents");
    return response.data;
  }

  async getMyTraderProfile() {
    const response = await this.client.get("/traders/me");
    return response.data;
  }

  async updateTraderProfile(data: {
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
  }) {
    const response = await this.client.patch("/traders/me", data);
    return response.data;
  }

  async updateUserProfile(data: {
    name?: string;
    email?: string;
    phone?: string;
  }) {
    const response = await this.client.patch("/auth/me", data);
    return response.data;
  }

  async changePassword(data: {
    currentPassword: string;
    newPassword: string;
  }) {
    const response = await this.client.patch("/auth/change-password", data);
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
}

export const apiClient = new ApiClient();
