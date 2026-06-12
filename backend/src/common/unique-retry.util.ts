import { Prisma } from "@prisma/client";

/**
 * Run an operation that allocates a human-readable sequential number
 * (INV-/COMM-/DN-/RET-…) by reading the current max and inserting. Two
 * concurrent allocations can pick the same number; the @unique constraint
 * turns that into a P2002 instead of a duplicate. Re-running the operation
 * re-reads the new max, so a bounded retry makes allocation safe without
 * locks. The operation MUST generate its number inside the callback.
 */
export async function retryOnUniqueCollision<T>(
  operation: () => Promise<T>,
  attempts = 5
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const isUniqueCollision =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      if (!isUniqueCollision || attempt >= attempts) throw error;
    }
  }
}
