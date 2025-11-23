import axios, { AxiosError, AxiosInstance } from "axios";
import type {
  ApiError,
  Project,
  SupplierOffer,
  CreateProjectPayload,
  BomPattern,
} from "@/lib/types";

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

  async updateUserProfile(data: {
    name?: string;
    email?: string;
    phone?: string;
  }) {
    const response = await this.client.patch("/auth/me", data);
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

  // Category methods
  async getCategories() {
    const response = await this.client.get("/categories");
    return response.data;
  }

  async getCategory(id: string) {
    const response = await this.client.get(`/categories/${id}`);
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

  // Order methods
  async createOrder(data: {
    items: Array<{ productId: string; quantity: number }>;
    paymentMethod: string;
    shippingCost?: number;
    shippingAddress: Record<string, unknown>;
    billingAddress?: Record<string, unknown>;
    notes?: string;
    depositAmount?: number;
    depositPercentage?: number;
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

  // Banner methods
  async getBanners() {
    const response = await this.client.get("/banners");
    return response.data;
  }

  // Projects (RFQ) methods
  async createProject(data: CreateProjectPayload): Promise<Project> {
    const response = await this.client.post("/projects", data);
    return response.data;
  }

  async getProjects(): Promise<Project[]> {
    const response = await this.client.get("/projects");
    return response.data;
  }

  async getProject(id: string): Promise<Project & { specifications?: any[]; bomItems?: any[]; offers?: SupplierOffer[] }> {
    const response = await this.client.get(`/projects/${id}`);
    return response.data;
  }

  async updateProject(id: string, data: Partial<CreateProjectPayload>): Promise<Project> {
    const response = await this.client.patch(`/projects/${id}`, data);
    return response.data;
  }

  async deleteProject(id: string): Promise<void> {
    await this.client.delete(`/projects/${id}`);
  }

  async generateProjectOffers(id: string): Promise<SupplierOffer[]> {
    const response = await this.client.post(`/projects/${id}/generate-offers`, {});
    return response.data;
  }

  async getProjectOffers(id: string): Promise<SupplierOffer[]> {
    const response = await this.client.get(`/projects/${id}/offers`);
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
}

export const apiClient = new ApiClient();
