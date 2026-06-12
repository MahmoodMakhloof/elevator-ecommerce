import { Prisma } from "@prisma/client";

/**
 * The only shape in which a User relation may be included in API-facing
 * queries. A bare `user: true` include serializes the raw row — including the
 * bcrypt `password` hash — into the JSON response. There is no global
 * serializer/omit guard (Prisma 5.7 predates client-level `omit`), so every
 * include must go through this select. Everything except `password`.
 */
export const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;
