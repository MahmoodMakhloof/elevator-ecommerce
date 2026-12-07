import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { OrderStatus, Prisma, ReturnStatus, ServiceRequestStatus, SubOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { PhoneAuthService, OtpRequestResult } from './phone-auth.service';
import { OtpChannelName } from './otp/otp-channel';
import { maskPhone } from './otp/review-login';
import {
  anonymizeUserAccount,
  collectUserMedia,
  deactivateTraderProfile,
  storageLocation,
} from '../users/account-anonymizer';
import { DeletionFacts, DeletionIssue, deletionIssues, hasBlockers } from './account-deletion.rules';

// PrismaService is a TransactionClient too: the same counts run before and inside the transaction.
type Db = Prisma.TransactionClient;

const OPEN_ORDER = { notIn: ['DELIVERED', 'CANCELLED'] as OrderStatus[] };
const OPEN_RETURN = { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED'] as ReturnStatus[] };
const ACTIVE_SERVICE: ServiceRequestStatus[] = ['RECEIPT_SUBMITTED', 'PAID', 'SCHEDULED', 'INSPECTED', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS'];
const ACTIVE_SUB_ORDER: SubOrderStatus[] = ['CONFIRMED', 'ASSIGNED', 'ACCEPTED', 'SHIPPED', 'DELIVERY_FAILED', 'RE_SCHEDULED'];

export interface DeletionPreview {
  canDelete: boolean;
  /** How the user re-confirms: a code to their sign-in phone, or their password (email-only accounts). */
  confirmWith: 'otp' | 'password';
  /** The sign-in phone the code goes to, masked. */
  phone: string | null;
  issues: DeletionIssue[];
}

/**
 * Self-service account deletion (App Store 5.1.1(v), Google Play account
 * deletion policy). The account is ANONYMIZED, exactly like a superadmin
 * anonymize (users/account-anonymizer.ts): personal data goes, orders,
 * invoices, wallet movements and commission records stay with a name-less
 * shell because accounting and the other party need them.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly phoneAuth: PhoneAuthService,
    private readonly storage: StorageService,
  ) {}

  private async account(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        isSuperAdmin: true,
        anonymizedAt: true,
        loginPhone: true,
        password: true,
        locale: true,
        traderProfile: { select: { id: true, commissionBalance: true } },
      },
    });
    if (!user || user.anonymizedAt) throw new NotFoundException('Account not found');
    if (user.isSuperAdmin || user.role === 'ADMIN' || user.role === 'FINANCE') {
      // Staff accounts are removed by an administrator (Superadmin → Admins), never from the app.
      throw new ForbiddenException('Staff accounts are removed by an administrator.');
    }
    return user;
  }

  async facts(db: Db, userId: string, traderId: string | null, commissionBalance: number): Promise<DeletionFacts> {
    const wallet = await db.customerWallet.findUnique({ where: { userId }, select: { id: true, balance: true } });
    const [
      ordersInFlight,
      cabinOrdersInFlight,
      returnsOpen,
      serviceRequestsActive,
      walletTopupsUnderReview,
      openPartRequests,
      orders,
      invoices,
    ] = await Promise.all([
      db.order.count({ where: { userId, status: OPEN_ORDER } }),
      db.cabinOrder.count({ where: { userId, status: OPEN_ORDER } }),
      db.returnRequest.count({ where: { userId, status: OPEN_RETURN } }),
      db.serviceRequest.count({ where: { customerId: userId, status: { in: ACTIVE_SERVICE } } }),
      wallet ? db.walletTopup.count({ where: { walletId: wallet.id, status: 'RECEIPT_SUBMITTED' } }) : Promise.resolve(0),
      db.partRequest.count({ where: { userId, status: 'OPEN' } }),
      db.order.count({ where: { userId } }),
      db.invoice.count({ where: { userId } }),
    ]);

    let trader: DeletionFacts['trader'] = null;
    if (traderId) {
      const [subOrdersInFlight, traderReturns, factoryOrders, activeOffers] = await Promise.all([
        db.subOrder.count({ where: { traderId, status: { in: ACTIVE_SUB_ORDER } } }),
        db.returnRequest.count({ where: { traderId, status: OPEN_RETURN } }),
        db.cabinOrder.count({ where: { manufacturerId: traderId, status: OPEN_ORDER } }),
        db.partOffer.count({ where: { traderId, status: 'ACTIVE' } }),
      ]);
      trader = {
        subOrdersInFlight,
        returnsOpen: traderReturns,
        cabinOrdersInFlight: factoryOrders,
        commissionBalance,
        activeOffers,
      };
    }

    const provider = await db.serviceProviderProfile.findUnique({ where: { userId }, select: { id: true } });
    const [tendersOpen, activeServiceContracts, openServiceJobs, providerOffers, providerBids] = await Promise.all([
      db.tender.count({ where: { customerId: userId, OR: [{ status: 'OPEN' }, { status: 'CLOSED', awardedBidId: null }] } }),
      db.serviceContract.count({
        where: { status: 'ACTIVE', OR: [{ customerId: userId }, ...(provider ? [{ providerId: provider.id }] : [])] },
      }),
      db.serviceJob.count({ where: { userId, status: 'OPEN' } }),
      provider ? db.serviceJobOffer.count({ where: { providerId: provider.id, status: 'ACTIVE' } }) : Promise.resolve(0),
      db.tenderBid.count({ where: { status: 'SUBMITTED', participant: { userId }, tender: { status: 'OPEN' } } }),
    ]);

    const walletWithdrawalsPending = await db.walletWithdrawal.count({ where: { userId, status: 'PENDING' } });

    return {
      walletWithdrawalsPending,
      tendersOpen,
      activeServiceContracts,
      openServiceJobs,
      provider: provider || providerBids ? { activeOffers: providerOffers, activeBids: providerBids } : null,
      ordersInFlight,
      cabinOrdersInFlight,
      returnsOpen,
      serviceRequestsActive,
      walletBalance: wallet ? Number(wallet.balance) : 0,
      walletTopupsUnderReview,
      openPartRequests,
      financialRecords: orders + invoices,
      trader,
    };
  }

  /** GET /auth/me/deletion — what would happen, and what stands in the way. */
  async preview(userId: string, locale?: string | null): Promise<DeletionPreview> {
    const user = await this.account(userId);
    const facts = await this.facts(
      this.prisma,
      userId,
      user.traderProfile?.id ?? null,
      Number(user.traderProfile?.commissionBalance ?? 0),
    );
    const issues = deletionIssues(facts, locale ?? user.locale);
    return {
      canDelete: !hasBlockers(issues),
      confirmWith: user.loginPhone ? 'otp' : 'password',
      phone: user.loginPhone ? maskPhone(user.loginPhone) : null,
      issues,
    };
  }

  /** POST /auth/me/deletion/code — the confirmation code goes to the account's own sign-in phone. */
  async sendCode(userId: string, channel: OtpChannelName = 'whatsapp', locale?: string | null): Promise<OtpRequestResult> {
    const user = await this.account(userId);
    if (!user.loginPhone) throw new BadRequestException('This account has no sign-in phone. Confirm with your password.');
    return this.phoneAuth.requestCode(user.loginPhone, new Date(), locale ?? user.locale, channel);
  }

  /** DELETE /auth/me — re-confirmed, re-checked inside the transaction, then anonymized. */
  async deleteAccount(
    userId: string,
    input: { code?: string; password?: string },
    meta: { ip?: string; userAgent?: string } = {},
    now = new Date(),
  ): Promise<{ deleted: true }> {
    const user = await this.account(userId);

    if (user.loginPhone) {
      if (!input.code) throw new BadRequestException('Enter the code we sent to your phone.');
      await this.phoneAuth.confirmCode(user.loginPhone, input.code, now);
    } else {
      const ok =
        !!input.password && !user.password.startsWith('!') && (await bcrypt.compare(input.password, user.password));
      if (!ok) throw new UnauthorizedException('The password is wrong.');
    }

    const traderId = user.traderProfile?.id ?? null;
    let files: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      // Re-checked here: an order placed between the preview and this call still blocks.
      const fresh = await tx.traderProfile.findUnique({ where: { userId }, select: { commissionBalance: true } });
      const issues = deletionIssues(await this.facts(tx, userId, traderId, Number(fresh?.commissionBalance ?? 0)), user.locale);
      if (hasBlockers(issues)) {
        throw new ConflictException({
          statusCode: 409,
          message: issues.filter((i) => i.severity === 'BLOCK').map((i) => i.message).join(' '),
          code: 'ACCOUNT_DELETION_BLOCKED',
          issues,
        });
      }
      files = await collectUserMedia(tx, userId);
      if (traderId) await deactivateTraderProfile(tx, traderId, now);
      const counts = await anonymizeUserAccount(tx, userId, now);
      await tx.activityLog.create({
        data: {
          userId,
          traderId,
          type: 'SYSTEM_EVENT',
          entityType: 'user',
          entityId: userId,
          action: 'self_deleted',
          description: 'Account deleted by its owner (anonymized)',
          metadata: { counts, role: user.role },
          ipAddress: meta.ip ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });
    });

    this.logger.log(`Account ${userId} deleted by its owner (${user.role}${traderId ? `, trader ${traderId}` : ''})`);
    await this.removeFiles(userId, files, now);
    return { deleted: true };
  }

  /** Best effort, after the commit: a storage hiccup must not resurrect the account. */
  private async removeFiles(userId: string, filenames: string[], now: Date): Promise<void> {
    if (filenames.length === 0) return;
    try {
      const assets = await this.prisma.uploadedAsset.findMany({
        where: { filename: { in: filenames }, uploaderId: userId, deletedAt: null },
        select: { id: true, kind: true, filename: true },
      });
      for (const asset of assets) {
        const where = storageLocation(asset.kind, asset.filename);
        if (!where) continue;
        try {
          await this.storage.delete(where.key, where.visibility);
          await this.prisma.uploadedAsset.update({ where: { id: asset.id }, data: { deletedAt: now } });
        } catch (err) {
          this.logger.warn(`Could not delete ${where.key} of deleted account ${userId}: ${(err as Error).message}`);
        }
      }
    } catch (err) {
      this.logger.warn(`File cleanup for deleted account ${userId} failed: ${(err as Error).message}`);
    }
  }
}
