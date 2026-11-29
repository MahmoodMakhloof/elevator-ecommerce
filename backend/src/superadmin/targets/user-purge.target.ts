import { BadRequestException, Injectable } from '@nestjs/common';
import { PurgeTargetKind } from '@prisma/client';
import { Blocker, PurgeCounts, PurgeTarget, PurgeTx, pruneCounts } from '../purge.types';
import { UserOwned, collectUserOwned, purgeUserOwned, snapshotUserOwned } from './user-owned';

export interface UserScope {
  owned: UserOwned;
}

@Injectable()
export class UserPurgeTarget implements PurgeTarget<UserScope> {
  readonly kind = PurgeTargetKind.USER;

  async label(tx: PurgeTx, id: string): Promise<string> {
    const user = await tx.user.findUniqueOrThrow({ where: { id }, select: { email: true, loginPhone: true } });
    // Phone-only accounts (WhatsApp OTP sign-in) have no email: confirm with the phone.
    return user.email ?? user.loginPhone ?? id;
  }

  async collect(tx: PurgeTx, id: string): Promise<UserScope> {
    // Staff accounts are not casually purgeable. Superadmins never are — that
    // covers purging yourself and deleting the last superadmin (the flag is
    // only granted from the shell). An ADMIN must first be deactivated under
    // Superadmin → Admins, so a purge can never be the way an admin is
    // removed from a live team.
    const account = await tx.user.findUniqueOrThrow({
      where: { id },
      select: { role: true, isActive: true, isSuperAdmin: true },
    });
    if (account.isSuperAdmin) {
      throw new BadRequestException('Superadmin accounts cannot be purged.');
    }
    if (account.role === 'ADMIN' && account.isActive) {
      throw new BadRequestException(
        'Active admin accounts cannot be purged. Deactivate it under Superadmin → Admins first.',
      );
    }

    // A trader's login carries a whole supply-side subtree that this target
    // knows nothing about. Silently deleting the user would strand it, so the
    // caller is sent to the target that does handle it.
    const trader = await tx.traderProfile.findUnique({
      where: { userId: id },
      select: { id: true },
    });
    if (trader) {
      throw new BadRequestException(
        `This user owns trader profile ${trader.id}. Purge it with kind=TRADER instead, ` +
          'which removes the supply-side data and this login together.',
      );
    }

    return { owned: await collectUserOwned(tx, id) };
  }

  counts(s: UserScope): PurgeCounts {
    const o = s.owned;
    return pruneCounts({
      users: 1,
      orders: o.orders.orderIds.length,
      orderItems: o.orders.orderItemIds.length,
      subOrders: o.orders.subOrderIds.length,
      invoices: o.orders.invoiceIds.length + o.invoiceIds.length,
      returnRequests: o.orders.returnRequestIds.length + o.returnRequestIds.length,
      deliveryNotes: o.orders.deliveryNoteIds.length,
      reviews: o.reviewIds.length,
      serviceRequests: o.serviceRequestIds.length,
      maintenanceSubscriptions: o.maintenanceSubscriptionIds.length,
      projects: o.projectIds.length,
      projectOrders: o.projectOrderIds.length,
      cabinDesigns: o.cabinDesignIds.length,
      cabinOrders: o.cabinOrderIds.length,
      wallets: o.walletId ? 1 : 0,
      foreignCommissionRecords: o.foreignCommissionRecordIds.length,
    });
  }

  async blockers(tx: PurgeTx, s: UserScope): Promise<Blocker[]> {
    const o = s.owned;
    const found: Blocker[] = [];

    const inFlight = await tx.order.count({
      where: { id: { in: o.orders.orderIds }, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
    });
    if (inFlight > 0) {
      found.push({
        code: 'ORDERS_IN_FLIGHT',
        severity: 'BLOCK',
        count: inFlight,
        messageAr: `${inFlight} طلب ما زال قيد التنفيذ ولم يُسلَّم أو يُلغَ بعد.`,
        messageEn: `${inFlight} order(s) are still in flight — neither delivered nor cancelled.`,
      });
    }

    if (o.walletId) {
      const wallet = await tx.customerWallet.findUniqueOrThrow({
        where: { id: o.walletId },
        select: { balance: true },
      });
      if (wallet.balance.greaterThan(0)) {
        found.push({
          code: 'WALLET_BALANCE',
          severity: 'BLOCK',
          count: 1,
          messageAr: `المحفظة بها رصيد ${wallet.balance.toString()} جنيه لم يُرد للعميل.`,
          messageEn: `The wallet still holds ${wallet.balance.toString()} EGP that was never returned.`,
        });
      }
    }

    const heldDeposits = await tx.cabinOrder.count({
      where: {
        id: { in: o.cabinOrderIds },
        depositStatus: { in: ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED'] },
      },
    });
    if (heldDeposits > 0) {
      found.push({
        code: 'DEPOSIT_UNSETTLED',
        severity: 'BLOCK',
        count: heldDeposits,
        messageAr: `${heldDeposits} عربون لم تتم تسويته بعد — المنصة ما زالت محتفظة بأموال العميل.`,
        messageEn: `${heldDeposits} deposit(s) are unsettled — the platform is still holding this customer's money.`,
      });
    }

    const pendingReturns = await tx.returnRequest.count({
      where: {
        id: { in: [...o.returnRequestIds, ...o.orders.returnRequestIds] },
        status: { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED'] },
      },
    });
    if (pendingReturns > 0) {
      found.push({
        code: 'RETURNS_PENDING',
        severity: 'BLOCK',
        count: pendingReturns,
        messageAr: `${pendingReturns} طلب مرتجع ما زال مفتوحًا.`,
        messageEn: `${pendingReturns} return request(s) are still open.`,
      });
    }

    // Not a reason to refuse, but the operator must know that a purge here
    // reaches into a trader's books: the commission on this customer's orders
    // is the trader's record, and it goes with the order.
    if (o.foreignCommissionRecordIds.length > 0) {
      found.push({
        code: 'FOREIGN_COMMISSION_HISTORY',
        severity: 'WARN',
        count: o.foreignCommissionRecordIds.length,
        messageAr: `سيتم حذف ${o.foreignCommissionRecordIds.length} سجل عمولة يخص تجارًا آخرين مع طلبات هذا العميل.`,
        messageEn: `${o.foreignCommissionRecordIds.length} commission record(s) belonging to other traders will be deleted along with this customer's orders.`,
      });
    }

    // Not a reason to refuse. These columns record who moved money on somebody
    // else's order and carry no foreign key, so the id cannot be released
    // without rewriting a financial audit trail — which is worse than a name
    // that no longer resolves. The operator is told, and the trace is kept.
    if (o.actorAuditTrailCount > 0) {
      found.push({
        code: 'ACTOR_AUDIT_TRAIL',
        severity: 'WARN',
        count: o.actorAuditTrailCount,
        messageAr: `هذا المستخدم مذكور في ${o.actorAuditTrailCount} حركة مالية على سجلات تخص آخرين. ستبقى الحركات كما هي مع معرّف مستخدم محذوف.`,
        messageEn: `This user is named on ${o.actorAuditTrailCount} money movement(s) belonging to other records. Those rows are kept, naming a user id that no longer resolves.`,
      });
    }

    return found;
  }

  snapshot(tx: PurgeTx, s: UserScope): Promise<Record<string, unknown>> {
    return snapshotUserOwned(tx, s.owned);
  }

  async purge(tx: PurgeTx, s: UserScope): Promise<PurgeCounts> {
    return pruneCounts(await purgeUserOwned(tx, s.owned));
  }

  async anonymize(tx: PurgeTx, s: UserScope): Promise<PurgeCounts> {
    const id = s.owned.userId;

    // The row survives because Order.userId is non-null: there is nothing to
    // detach the purchase history to. tokenVersion++ revokes any JWT already
    // issued, which deactivation alone would not do until expiry.
    await tx.user.update({
      where: { id },
      data: {
        email: `deleted-${id}@montralift.invalid`,
        name: 'حساب محذوف',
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
        password: `!anonymized-${id}`,
        isActive: false,
        anonymizedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
    });

    const counts: PurgeCounts = { users: 1 };
    counts.addresses = (await tx.address.deleteMany({ where: { userId: id } })).count;
    counts.favorites = (await tx.favorite.deleteMany({ where: { userId: id } })).count;
    counts.chatConversations = (
      await tx.chatConversation.deleteMany({ where: { userId: id } })
    ).count;
    counts.notifications = (await tx.notification.deleteMany({ where: { userId: id } })).count;
    counts.deviceTokens = (await tx.deviceToken.deleteMany({ where: { userId: id } })).count;

    return pruneCounts(counts);
  }
}
