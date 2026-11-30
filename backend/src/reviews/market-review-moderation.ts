import { NotFoundException } from "@nestjs/common";

/**
 * Open-market ("rate the trader after contact") review moderation.
 *
 * A hidden review (isPublic = false) stays in the database but no longer counts
 * in the trader's rating. The rating itself is recomputed by the open market
 * (OpenMarketService.refreshTraderRating, which leaves hidden reviews out), so
 * the caller passes that function in.
 */

type Db = {
  review: {
    findUnique(args: any): Promise<any>;
    update(args: any): Promise<any>;
  };
};

export type RefreshTraderRating = (traderId: string) => Promise<unknown>;

/** Hide or show one open-market review, then refresh the trader's rating. */
export async function setMarketReviewVisibility(db: Db, refresh: RefreshTraderRating, reviewId: string, isPublic: boolean) {
  const review = await db.review.findUnique({
    where: { id: reviewId },
    select: { id: true, traderId: true, partOfferId: true },
  });
  if (!review || !review.partOfferId) throw new NotFoundException("Review not found");
  await db.review.update({ where: { id: reviewId }, data: { isPublic } });
  const rating = review.traderId ? await refresh(review.traderId) : null;
  return { id: reviewId, isPublic, traderRating: rating };
}
