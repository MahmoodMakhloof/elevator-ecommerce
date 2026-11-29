/** Shapes shared by several API modules. */

/** Standard paged list returned by the API (`?page=&limit=`). */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PageQuery {
  page?: number;
  limit?: number;
}

/** Prisma Decimal columns arrive as strings; plain numbers elsewhere. */
export type Money = string | number;

/** ISO 8601 timestamp string as serialized by the API. */
export type IsoDate = string;
