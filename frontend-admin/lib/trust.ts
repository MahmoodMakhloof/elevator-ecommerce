/** Admin types for review moderation and the completed-projects gallery. */
export interface AdminOrderReview {
  orderId: string;
  orderNumber: string | null;
  customerName: string | null;
  customerId: string | null;
  rating: number;
  comment: string | null;
  isPublic: boolean;
  createdAt: string;
}

export interface AdminOrderReviewPage {
  items: AdminOrderReview[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminCompletedProject {
  id: string;
  title: string;
  titleAr: string | null;
  governorate: string;
  buildingType: string;
  floors: number;
  elevatorsCount: number | null;
  description: string;
  images: string[];
  completedAt: string | null;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompletedProjectInput {
  title: string;
  titleAr?: string;
  governorate: string;
  buildingType: string;
  floors: number;
  elevatorsCount?: number;
  description: string;
  images: string[];
  completedAt?: string;
  isPublished?: boolean;
  sortOrder?: number;
}
