import { Prisma } from '@prisma/client';

/**
 * Scrubbing a person out of an account while keeping the rows the books need.
 *
 * Shared by the superadmin ANONYMIZE purge (src/superadmin/targets/user-purge.target.ts)
 * and the self-service deletion (src/auth/account-deletion.service.ts, Apple 5.1.1(v) /
 * Google Play): both must leave exactly the same thing behind.
 *
 * The User row survives because Order.userId (and invoices, wallet, reveals…)
 * are non-null: there is nothing to detach the purchase history to. What stays
 * is a name-less, phone-less, login-less shell that those records point at.
 */

type Tx = Prisma.TransactionClient;
export type AnonymizeCounts = Record<string, number>;

/** The display name every anonymized account gets. */
export const DELETED_ACCOUNT_NAME = 'حساب محذوف';

export function deletedAccountEmail(userId: string): string {
  return `deleted-${userId}@montralift.invalid`;
}

/**
 * Personal data of the user: identity fields, sign-in phone, addresses,
 * favourites, chats, notifications, push tokens, verification documents, and
 * the photos / voice notes / free text of their open-market requests.
 *
 * tokenVersion++ revokes every JWT already issued (deactivation alone would
 * let them live until expiry). Files in storage are not touched here — a
 * transaction cannot roll a deleted object back — so callers that want the
 * files gone read the references first (see collectUserMedia) and delete them
 * after the commit.
 */
export async function anonymizeUserAccount(tx: Tx, userId: string, now = new Date()): Promise<AnonymizeCounts> {
  const before = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { loginPhone: true } });

  await tx.user.update({
    where: { id: userId },
    data: {
      email: deletedAccountEmail(userId),
      name: DELETED_ACCOUNT_NAME,
      phone: null,
      whatsappChatId: null,
      whatsappPhone: null,
      whatsappNotify: false,
      whatsappLinkCode: null,
      whatsappLinkCodeExpires: null,
      // Phone sign-in identity and the verified badge are personal data too;
      // a kept loginPhone would also lock the number out of signing up again.
      loginPhone: null,
      loginPhoneVerifiedAt: null,
      proType: null,
      proCompanyName: null,
      proVerifiedAt: null,
      passwordResetToken: null,
      passwordResetExpires: null,
      password: `!anonymized-${userId}`,
      isActive: false,
      anonymizedAt: now,
      tokenVersion: { increment: 1 },
    },
  });

  const counts: AnonymizeCounts = { users: 1 };
  counts.addresses = (await tx.address.deleteMany({ where: { userId } })).count;
  counts.favorites = (await tx.favorite.deleteMany({ where: { userId } })).count;
  counts.chatConversations = (await tx.chatConversation.deleteMany({ where: { userId } })).count;
  counts.notifications = (await tx.notification.deleteMany({ where: { userId } })).count;
  counts.deviceTokens = (await tx.deviceToken.deleteMany({ where: { userId } })).count;
  // ID cards and commercial registers: kept only while the account exists.
  counts.customerVerifications = (await tx.customerVerification.deleteMany({ where: { userId } })).count;

  // Open market: a request still open stops collecting offers; every request
  // loses the photos, voice note and free text (traders keep the one-line
  // title on offers they already sent, which names a part, not a person).
  counts.partRequestsCancelled = (
    await tx.partRequest.updateMany({
      where: { userId, status: 'OPEN' },
      data: { status: 'CANCELLED', closedAt: now },
    })
  ).count;
  counts.partRequestsScrubbed = (
    await tx.partRequest.updateMany({
      where: { userId },
      data: { images: Prisma.DbNull, voiceNoteUrl: null, description: null, attachments: Prisma.DbNull },
    })
  ).count;
  // Used market (used-market/): listings leave the market and lose their free text and private
  // documents; open wanted ads close; saved listings go.
  counts.usedListingsRemoved = (
    await tx.usedListing.updateMany({ where: { sellerUserId: userId }, data: { removedAt: now, description: null, documents: Prisma.DbNull } })
  ).count;
  counts.usedWantedClosed = (await tx.usedWantedAd.updateMany({ where: { buyerUserId: userId, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: now } })).count;
  counts.usedFavorites = (await tx.usedFavorite.deleteMany({ where: { userId } })).count;

  // Services (providers/, service-jobs/, tenders/): open jobs close, the provider
  // profile leaves the directory, live offers and sealed bids are withdrawn.
  Object.assign(counts, await retireServicesFootprint(tx, userId, now));

  if (before.loginPhone) {
    counts.phoneOtps = (await tx.phoneOtp.deleteMany({ where: { phone: before.loginPhone } })).count;
  }
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}

/**
 * A trader / cabin factory leaving: the profile row stays (commission
 * records, ledgers and invoices point at it) but it stops receiving anything.
 * isActive=false is what the open-market dispatch and the store assignment
 * filter on; categories and export countries go too so a later reactivation
 * by an admin starts from a clean slate.
 */
export async function deactivateTraderProfile(tx: Tx, traderId: string, now = new Date()): Promise<AnonymizeCounts> {
  await tx.traderProfile.update({
    where: { id: traderId },
    data: {
      isActive: false,
      anonymizedAt: now,
      phone: null,
      whatsappChatId: null,
      whatsappPhone: null,
      whatsappNotify: false,
      whatsappLinkCode: null,
      whatsappLinkCodeExpires: null,
    },
  });
  const counts: AnonymizeCounts = { traderProfiles: 1 };
  counts.traderCategories = (await tx.traderCategory.deleteMany({ where: { traderId } })).count;
  counts.traderServedCountries = (await tx.traderServedCountry.deleteMany({ where: { traderId } })).count;
  counts.partOffersWithdrawn = (
    await tx.partOffer.updateMany({ where: { traderId, status: 'ACTIVE' }, data: { status: 'WITHDRAWN' } })
  ).count;
  // No push / WhatsApp fallback / reminder for requests already dispatched.
  counts.dispatchesDeclined = (
    await tx.partRequestDispatch.updateMany({ where: { traderId, declinedAt: null }, data: { declinedAt: now } })
  ).count;
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}

/**
 * What a deleted account leaves behind on the services side. Blocking states
 * (ACTIVE contracts, tenders awaiting a decision) are refused before this runs
 * (auth/account-deletion.rules.ts); this cleans what is safe to close.
 */
export async function retireServicesFootprint(tx: Tx, userId: string, now = new Date()): Promise<AnonymizeCounts> {
  const counts: AnonymizeCounts = {};
  counts.serviceJobsCancelled = (
    await tx.serviceJob.updateMany({ where: { userId, status: 'OPEN' }, data: { status: 'CANCELLED', closedAt: now } })
  ).count;
  const provider = await tx.serviceProviderProfile.findUnique({ where: { userId }, select: { id: true } });
  if (provider) {
    counts.providerProfileHidden = (
      await tx.serviceProviderProfile.updateMany({
        where: { id: provider.id },
        data: { hiddenAt: now, hiddenReason: 'ACCOUNT_DELETED', acceptingJobs: false },
      })
    ).count;
    const offers = await tx.serviceJobOffer.findMany({ where: { providerId: provider.id, status: 'ACTIVE' }, select: { jobId: true } });
    counts.serviceOffersWithdrawn = (
      await tx.serviceJobOffer.updateMany({ where: { providerId: provider.id, status: 'ACTIVE' }, data: { status: 'WITHDRAWN' } })
    ).count;
    // offersCount tracks active offers on each job.
    for (const jobId of new Set(offers.map((o) => o.jobId))) {
      const active = await tx.serviceJobOffer.count({ where: { jobId, status: 'ACTIVE' } });
      await tx.serviceJob.update({ where: { id: jobId }, data: { offersCount: active } });
    }
    counts.serviceDispatchesDeclined = (
      await tx.serviceJobDispatch.updateMany({ where: { providerId: provider.id, declinedAt: null }, data: { declinedAt: now } })
    ).count;
  }
  counts.tenderBidsWithdrawn = (
    await tx.tenderBid.updateMany({
      where: { status: 'SUBMITTED', participant: { userId }, tender: { status: 'OPEN' } },
      data: { status: 'WITHDRAWN', withdrawnAt: now },
    })
  ).count;
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}

/** Last path segment of an upload URL we issued ("…/uploads/voice/123-ab.m4a" → "123-ab.m4a"). */
export function uploadFilename(url: unknown): string | null {
  if (typeof url !== 'string' || !url) return null;
  const path = url.split(/[?#]/)[0];
  const name = path.slice(path.lastIndexOf('/') + 1);
  return /^[\w.-]{1,200}$/.test(name) ? name : null;
}

/**
 * File names of the user's request photos, voice notes and verification
 * documents. Read BEFORE anonymizeUserAccount scrubs the references.
 */
export async function collectUserMedia(tx: Tx, userId: string): Promise<string[]> {
  const names = new Set<string>();
  const requests = await tx.partRequest.findMany({ where: { userId }, select: { images: true, voiceNoteUrl: true } });
  for (const r of requests) {
    if (Array.isArray(r.images)) for (const img of r.images) addName(names, img);
    addName(names, r.voiceNoteUrl);
  }
  const verifications = await tx.customerVerification.findMany({ where: { userId }, select: { documents: true } });
  for (const v of verifications) {
    if (Array.isArray(v.documents)) {
      for (const d of v.documents) addName(names, d && typeof d === 'object' ? (d as { url?: unknown }).url : d);
    }
  }
  return [...names];
}

function addName(into: Set<string>, url: unknown) {
  const name = uploadFilename(url);
  if (name) into.add(name);
}

/** Where an UploadedAsset of this kind lives (see src/upload/upload.service.ts). */
export function storageLocation(kind: string, filename: string): { key: string; visibility: 'public' | 'private' } | null {
  switch (kind) {
    case 'IMAGE':
      return { key: `uploads/${filename}`, visibility: 'public' };
    case 'AUDIO':
      return { key: `uploads/voice/${filename}`, visibility: 'public' };
    case 'VERIFICATION_DOC':
      return { key: `verification/${filename}`, visibility: 'private' };
    default:
      // Receipts are payment evidence: they stay with the financial records.
      return null;
  }
}
