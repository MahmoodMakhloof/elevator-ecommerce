import { BadRequestException, Injectable } from '@nestjs/common';
import { PurgeTargetKind } from '@prisma/client';
import { Blocker, PurgeCounts, PurgeTarget, PurgeTx, pruneCounts, userLabel } from '../purge.types';
import { UserOwned, collectUserOwned, purgeUserOwned, snapshotUserOwned } from './user-owned';
import {
  Footprint,
  StoredFile,
  applyRecount,
  collectFootprint,
  footprintCounts,
  purgeFootprint,
  snapshotFootprint,
} from '../footprint/footprint';
import { sharedContractsWarning } from '../footprint/warnings';
import { anonymizeUserAccount } from '../../users/account-anonymizer';

export interface UserScope {
  owned: UserOwned;
  /** Market, services, tenders, used market, usage events…: what names the user without a foreign key. */
  footprint: Footprint;
}

@Injectable()
export class UserPurgeTarget implements PurgeTarget<UserScope> {
  readonly kind = PurgeTargetKind.USER;

  async label(tx: PurgeTx, id: string): Promise<string> {
    return userLabel(
      await tx.user.findUniqueOrThrow({ where: { id }, select: { id: true, email: true, loginPhone: true, anonymizedAt: true } }),
    );
  }

  async collect(tx: PurgeTx, id: string): Promise<UserScope> {
    // Staff accounts are not casually purgeable. Superadmins never are — that
    // covers purging yourself and deleting the last superadmin (the flag is
    // only granted from the shell). An ADMIN must first be deactivated under
    // Superadmin → Admins, so a purge can never be the way an admin is
    // removed from a live team.
    const account = await tx.user.findUniqueOrThrow({
      where: { id },
      select: { role: true, isActive: true, isSuperAdmin: true, loginPhone: true, phone: true, whatsappPhone: true },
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

    const owned = await collectUserOwned(tx, id);
    const footprint = await collectFootprint(tx, {
      live: { User: [id] },
      missing: { Order: owned.orders.orderIds },
      phones: [account.loginPhone, account.phone, account.whatsappPhone],
    });
    return { owned, footprint };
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
      cabinDesigns: o.cabinDesignIds.length,
      cabinOrders: o.cabinOrderIds.length,
      wallets: o.walletId ? 1 : 0,
      foreignCommissionRecords: o.foreignCommissionRecordIds.length,
      ...footprintCounts(s.footprint),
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

    const contracts = await sharedContractsWarning(tx, s.footprint);
    if (contracts) found.push(contracts);

    return found;
  }

  async snapshot(tx: PurgeTx, s: UserScope): Promise<Record<string, unknown>> {
    return { ...(await snapshotUserOwned(tx, s.owned)), footprint: await snapshotFootprint(tx, s.footprint) };
  }

  files(s: UserScope): StoredFile[] {
    return s.footprint.files;
  }

  async purge(tx: PurgeTx, s: UserScope): Promise<PurgeCounts> {
    const footprint = await purgeFootprint(tx, s.footprint);
    const owned = await purgeUserOwned(tx, s.owned);
    await applyRecount(tx, s.footprint.recount);
    return pruneCounts({ ...owned, ...footprint });
  }

  async anonymize(tx: PurgeTx, s: UserScope): Promise<PurgeCounts> {
    // Same scrub as the self-service deletion (DELETE /auth/me): one shared
    // definition of what "anonymized" leaves behind. Orders, invoices and the
    // wallet stay attached to the anonymized row because Order.userId is non-null.
    return pruneCounts(await anonymizeUserAccount(tx, s.owned.userId));
  }
}
