import { SAFE_USER_SELECT } from "../common/safe-user.select";
import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { PrismaService } from "../prisma/prisma.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { CommissionService } from "../commissions/commission.service";
import { lockTraderLedger, nextLedgerTimestamp } from "../commissions/ledger-lock.util";
import { computeSupplierView } from "../sub-orders/supplier-view.util";
import { SettingsService } from "../settings/settings.service";
import { escapeHtml } from "../common/html.util";
import { montraMarkSvg } from "../common/invoice-template";
import { retryOnUniqueCollision } from "../common/unique-retry.util";
import { toCustomerSafe } from "../sub-orders/customer-view.util";
import {
  DeliveryNoteStatus,
  DeliveryConfirmationType,
  SubOrderStatus,
  OrderStatus,
} from "@prisma/client";
import {
  Decimal,
  toDecimal,
  toNumber,
  round2,
} from "../common/money.util";
import { toSupplierAddress } from "../common/supplier-address.util";

@Injectable()
export class DeliveryNotesService {
  private readonly logger = new Logger(DeliveryNotesService.name);

  constructor(
    private prisma: PrismaService,
    private commissionService: CommissionService,
    private settingsService: SettingsService,
    private moduleRef: ModuleRef
  ) {}

  /**
   * SubOrdersModule imports this module, so SubOrdersService is resolved
   * lazily rather than injected (no module cycle).
   */
  private subOrdersService(): SubOrdersService {
    return this.moduleRef.get(SubOrdersService, { strict: false });
  }

  /**
   * Enforce object-level access control for a delivery note.
   * - ADMIN: full access.
   * - TRADER: access if they delivered the note OR are the assigned trader
   *   on the underlying SubOrder / ProjectOrder.
   * - CUSTOMER: access only to notes for their own orders/projects.
   * Service-layer enforcement is the safety net for every controller endpoint.
   */
  private async assertDeliveryNoteAccess(
    deliveryNote: {
      deliveredBy?: string | null;
      subOrder?: {
        order?: { userId: string } | null;
        trader?: { id: string } | null;
      } | null;
      projectOrder?: { userId: string; traderId?: string | null } | null;
    },
    caller: { id: string; role: string }
  ) {
    if (caller.role === 'ADMIN') {
      return;
    }

    if (caller.role === 'TRADER') {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: caller.id },
        select: { id: true },
      });
      if (!trader) {
        throw new ForbiddenException(
          'You are not authorized to access this delivery note'
        );
      }
      const isDeliverer = deliveryNote.deliveredBy === trader.id;
      const isSubOrderTrader =
        deliveryNote.subOrder?.trader?.id === trader.id;
      const isProjectOrderTrader =
        deliveryNote.projectOrder?.traderId === trader.id;
      if (!isDeliverer && !isSubOrderTrader && !isProjectOrderTrader) {
        throw new ForbiddenException(
          'You are not authorized to access this delivery note'
        );
      }
      return;
    }

    if (caller.role === 'CUSTOMER') {
      const orderOwnerId =
        deliveryNote.subOrder?.order?.userId ||
        deliveryNote.projectOrder?.userId;
      if (!orderOwnerId || orderOwnerId !== caller.id) {
        throw new ForbiddenException(
          'You are not authorized to access this delivery note'
        );
      }
      return;
    }

    throw new ForbiddenException('Unsupported role for delivery note access');
  }

  /**
   * The JSON delivery-note reads (`GET /delivery-notes/:id`,
   * `GET /delivery-notes/sub-orders/:subOrderId`) used to return the raw
   * Prisma row straight through for every role, including CUSTOMER — full
   * `vendor`/`subOrder.trader` (companyName, city, governorate, email/phone
   * via their nested `user`) and the `deliveredBy` scalar (the supplier's
   * TraderProfile id). Only the HTML render (`renderSupplierBlock`) had ever
   * been taught to redact for the customer audience. Apply the same rule
   * here: a customer gets Montra's name via the HTML template, never the
   * real supplier, so the JSON view must not hand it back either. The
   * embedded `subOrder`/`commissionRecord` also carry internal cost fields
   * (internalPrice/adminMargin/commission margin) that get the same
   * treatment via `stripInternalCostFields`. `commissionRecord` (the
   * platform's accrued margin on this delivery — id/margin/status) has no
   * customer use at all, so rather than chase its `margin` field by name
   * (too generic a key to add to the shared cost-field list without risking
   * an unrelated, unintentionally-safe `margin` elsewhere getting stripped
   * too), the whole relation is dropped for the customer view.
   */
  private redactDeliveryNoteForCustomer<T extends { deliveredBy?: string | null; commissionRecord?: unknown }>(
    note: T
  ): Omit<T, "deliveredBy" | "commissionRecord" | "confirmedBy" | "notes" | "commissionRecordId"> {
    // toCustomerSafe also drops the assignment trail / rejection reasons of the
    // embedded sub-order. `confirmedBy` is a supplier/admin user id when the
    // note was confirmed on the supplier side, and `notes` is supplier/admin
    // free text — neither belongs in the customer's copy.
    const {
      deliveredBy: _deliveredBy,
      commissionRecord: _commissionRecord,
      commissionRecordId: _commissionRecordId,
      confirmedBy: _confirmedBy,
      notes: _notes,
      ...rest
    } = toCustomerSafe(note) as any;
    return rest;
  }

  /**
   * The customer's copy names Montra, never the supplier — a delivery note
   * that carries the supplier's company name and email is a direct
   * disintermediation channel around the platform. Trader/admin copies keep
   * showing the real supplier.
   */
  private renderSupplierBlock(
    trader:
      | {
          companyName?: string | null;
          user?: { name?: string | null; email?: string | null } | null;
        }
      | null
      | undefined,
    audience: "CUSTOMER" | "INTERNAL",
    company: { name?: string | null; email?: string | null; phone?: string | null }
  ): string {
    if (audience === "CUSTOMER") {
      const companyName = company?.name || "Montra";
      return `
      <div class="info-box">
        <h3>معلومات المورد</h3>
        <div class="info-content">
          <p><strong>${escapeHtml(companyName)}</strong></p>
          ${company?.phone ? `<p class="info-sub">${escapeHtml(company.phone)}</p>` : ""}
          ${company?.email ? `<p class="info-sub">${escapeHtml(company.email)}</p>` : ""}
        </div>
      </div>`;
    }

    if (!trader) {
      return `
      <div class="info-box">
        <h3>معلومات المورد</h3>
        <div class="info-content"><p class="info-sub">غير متوفر</p></div>
      </div>`;
    }

    return `
      <div class="info-box">
        <h3>معلومات المورد</h3>
        <div class="info-content">
          <p><strong>${escapeHtml(trader.companyName || trader.user?.name || "مورد")}</strong></p>
          ${trader.user?.name && trader.user.name !== trader.companyName ? `<p class="info-sub">${escapeHtml(trader.user.name)}</p>` : ''}
          <p class="info-sub">${escapeHtml(trader.user?.email || '')}</p>
        </div>
      </div>`;
  }

  /**
   * Generate delivery note number (format: DN-2025-000001)
   */
  private async generateDeliveryNoteNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `DN-${currentYear}-`;

    // Get last delivery note of current year
    const lastNote = await this.prisma.deliveryNote.findFirst({
      where: {
        deliveryNoteNumber: { startsWith: prefix },
      },
      orderBy: { deliveryNoteNumber: "desc" },
    });

    let sequence = 1;
    if (lastNote) {
      const lastSequence = parseInt(
        lastNote.deliveryNoteNumber.replace(prefix, "")
      );
      sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Create delivery note for SubOrder or ProjectOrder
   * Business Rule: Only ONE delivery note per SubOrder/ProjectOrder
   * 
   * @param options - Either { subOrderId, traderId } or { projectOrderId, traderId }
   * @param notes - Optional notes
   */
  async createDeliveryNote(
    options: { subOrderId: string; traderId: string; projectOrderId?: never } | 
             { projectOrderId: string; traderId: string; subOrderId?: never },
    notes?: string
  ) {
    const { subOrderId, projectOrderId, traderId } = options;

    // Handle ProjectOrder delivery note creation
    if (projectOrderId) {
      return this.createDeliveryNoteForProjectOrder(projectOrderId, traderId, notes);
    }

    // Handle SubOrder delivery note creation (existing logic)
    if (!subOrderId) {
      throw new BadRequestException('Either subOrderId or projectOrderId must be provided');
    }

    // ✅ Check if delivery note already exists
    const existing = await this.prisma.deliveryNote.findFirst({
      where: { subOrderId },
    });

    if (existing) {
      return existing; // Return existing instead of throwing error
    }

    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: true,
              },
            },
          },
        },
        order: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    if (subOrder.traderId !== traderId) {
      throw new BadRequestException("SubOrder does not belong to this trader");
    }

    // ✅ Validate SubOrder status
    if (
      !["SHIPPED", "DELIVERED"].includes(subOrder.status)
    ) {
      throw new BadRequestException(
        `SubOrder must be in SHIPPED or DELIVERED status to create delivery note`
      );
    }

    // Prepare items (without prices)
    const items = subOrder.subOrderItems.map((soi) => ({
      itemId: soi.orderItem.itemId,
      itemName: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      quantity: soi.orderItem.quantity,
      unit: "PCS",
    }));

    // Prepare customer details
    const shippingAddress = subOrder.order.shippingAddress as any;
    const customerDetails = {
      name: shippingAddress?.name || subOrder.order.user?.name || "Unknown",
      address: shippingAddress?.street || "N/A",
      city: shippingAddress?.city || "N/A",
      phone: shippingAddress?.phone || subOrder.order.user?.phone || "N/A",
      email: subOrder.order.user?.email || "",
    };

    // Create delivery note. Number allocation is read-max-then-insert, so a
    // concurrent creation can collide on @unique deliveryNoteNumber — retry
    // regenerates from the new max.
    const deliveryNote = await retryOnUniqueCollision(async () => {
      const deliveryNoteNumber = await this.generateDeliveryNoteNumber();
      return this.prisma.deliveryNote.create({
        data: {
          deliveryNoteNumber,
          subOrderId,
          orderId: subOrder.orderId,
          items,
          customerDetails,
          deliveredBy: traderId,
          deliveredAt: new Date(),
          status: DeliveryNoteStatus.PENDING,
          notes,
        },
        include: {
          subOrder: {
            include: {
              order: {
                include: {
                  user: { select: SAFE_USER_SELECT },
                },
              },
            },
          },
          vendor: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
      });
    });

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} created for SubOrder ${subOrderId}`
    );

    return deliveryNote;
  }

  /**
   * Create delivery note for ProjectOrder
   * @private
   */
  private async createDeliveryNoteForProjectOrder(
    projectOrderId: string,
    traderId: string,
    notes?: string
  ) {
    // ✅ Check if delivery note already exists
    const existing = await this.prisma.deliveryNote.findFirst({
      where: { projectOrderId },
    });

    if (existing) {
      return existing; // Return existing instead of creating duplicate
    }

    // Get project order with full details
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        project: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException('ProjectOrder not found');
    }

    if (projectOrder.traderId !== traderId) {
      throw new BadRequestException('ProjectOrder does not belong to this trader');
    }

    // ✅ Validate ProjectOrder status
    // Note: Handles null/undefined status gracefully with includes() check
    if (!['SHIPPED', 'DELIVERED'].includes(projectOrder.status)) {
      throw new BadRequestException(
        `ProjectOrder must be in SHIPPED or DELIVERED status to create delivery note`
      );
    }

    // Prepare items (names and quantities only, no prices)
    const items = projectOrder.items.map((item) => ({
      itemId: item.itemId,
      itemName: item.item?.name || item.item?.nameAr || 'Unknown Item',
      quantity: item.quantity,
      unit: 'PCS',
    }));

    // Prepare customer details
    const shippingAddress = projectOrder.shippingAddress as any;
    const customerDetails = {
      name: shippingAddress?.name || projectOrder.user?.name || 'Unknown',
      address: shippingAddress?.street || 'N/A',
      city: shippingAddress?.city || 'N/A',
      phone: shippingAddress?.phone || projectOrder.user?.phone || 'N/A',
      email: projectOrder.user?.email || '',
    };

    // Create delivery note (retry regenerates the number on a concurrent
    // @unique deliveryNoteNumber collision).
    const deliveryNote = await retryOnUniqueCollision(async () => {
      const deliveryNoteNumber = await this.generateDeliveryNoteNumber();
      return this.prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber,
        projectOrderId,
        items,
        customerDetails,
        deliveredBy: traderId,
        deliveredAt: new Date(),
        status: DeliveryNoteStatus.PENDING,
        notes,
      },
      include: {
        projectOrder: {
          include: {
            user: { select: SAFE_USER_SELECT },
            trader: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            },
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
      });
    });

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} created for ProjectOrder ${projectOrderId}`
    );

    return deliveryNote;
  }

  /**
   * Confirm delivery
   * Trigger: Vendor/Client/Admin confirms delivery
   * Effect: Creates commission record and ledger entry
   */
  async confirmDelivery(
    deliveryNoteId: string,
    confirmationType: DeliveryConfirmationType,
    caller: { id: string; role: string },
    notes?: string
  ) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id: deliveryNoteId },
      include: {
        subOrder: {
          include: {
            trader: true,
            order: { select: { userId: true } },
          },
        },
        projectOrder: {
          select: { userId: true, status: true, traderId: true },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${deliveryNoteId} not found`);
    }

    await this.assertDeliveryNoteAccess(deliveryNote, caller);

    // ✅ Validate status
    if (deliveryNote.status === DeliveryNoteStatus.CONFIRMED) {
      // The supplier (VENDOR_CLICK) or the timeout (AUTO) may have confirmed
      // first. The customer's acknowledgement still matters: it is what
      // releases the supplier's held-money payable for payout early
      // (CommissionService.unreleasedSubOrderPayables), so record it instead
      // of refusing. confirmedAt/confirmedBy keep the original confirmation.
      if (
        confirmationType === DeliveryConfirmationType.CLIENT_ACK &&
        caller.role === "CUSTOMER" &&
        deliveryNote.confirmationType !== DeliveryConfirmationType.CLIENT_ACK &&
        deliveryNote.confirmationType !== DeliveryConfirmationType.ADMIN_OVERRIDE
      ) {
        const updatedNote = await this.prisma.deliveryNote.update({
          where: { id: deliveryNoteId },
          data: { confirmationType: DeliveryConfirmationType.CLIENT_ACK },
        });
        return { updatedNote, commissionRecord: null as any };
      }
      throw new BadRequestException("Delivery already confirmed");
    }

    if (deliveryNote.status === DeliveryNoteStatus.REJECTED) {
      throw new BadRequestException(
        "Cannot confirm a rejected delivery note"
      );
    }

    // A delivery note can only confirm goods that are actually out for
    // delivery. A SHIPPED sub-order is delivered through the one real delivery
    // path (conditional status write, deliveredAt, order status, COD paid,
    // supplier reliability, commission) — never by flipping the status here.
    if (deliveryNote.subOrderId) {
      const current = await this.prisma.subOrder.findUnique({
        where: { id: deliveryNote.subOrderId },
        select: { status: true, traderId: true },
      });
      if (current?.status === SubOrderStatus.SHIPPED && current.traderId) {
        await this.subOrdersService().updateSubOrderStatus(
          deliveryNote.subOrderId,
          current.traderId,
          "DELIVERED",
          caller.id === "system" ? undefined : caller.id
        );
      } else if (current?.status !== SubOrderStatus.DELIVERED) {
        throw new BadRequestException(
          `Cannot confirm delivery: SubOrder must be SHIPPED (current: ${current?.status ?? "missing"})`
        );
      }
    }

    // Deferred ProjectOrder commission accrual flag (see branch below): the
    // project-order accrual opens its own transaction, so it runs after this one.
    let needsProjectOrderAccrual = false;

    // ✅ ATOMIC TRANSACTION: Update delivery note + Trigger commission
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Update delivery note
      const updatedNote = await tx.deliveryNote.update({
        where: { id: deliveryNoteId },
        data: {
          status: DeliveryNoteStatus.CONFIRMED,
          confirmationType,
          confirmedAt: new Date(),
          confirmedBy: caller.id,
          notes: notes || deliveryNote.notes,
        },
      });

      // 2. The sub-order was delivered above; re-check it stayed that way.
      // ProjectOrders keep their own status flip, never resurrecting a
      // cancelled or already-delivered order.
      if (deliveryNote.subOrderId) {
        const subOrder = await tx.subOrder.findUnique({
          where: { id: deliveryNote.subOrderId },
          select: { status: true },
        });
        if (subOrder?.status !== SubOrderStatus.DELIVERED) {
          throw new BadRequestException(
            `Cannot confirm delivery: SubOrder is ${subOrder?.status}`
          );
        }
      } else if (deliveryNote.projectOrderId) {
        // Conditional write: a trader cancel (which restores stock) committing
        // after a plain read here used to be overwritten with DELIVERED, so the
        // order ended delivered, commissioned and with its stock restored.
        const { count } = await tx.projectOrder.updateMany({
          where: {
            id: deliveryNote.projectOrderId,
            status: { notIn: [OrderStatus.CANCELLED, OrderStatus.DELIVERED] },
          },
          data: { status: OrderStatus.DELIVERED },
        });
        if (count === 0) {
          const projectOrder = await tx.projectOrder.findUnique({
            where: { id: deliveryNote.projectOrderId },
            select: { status: true },
          });
          if (projectOrder?.status !== OrderStatus.DELIVERED) {
            throw new BadRequestException(
              `Cannot confirm delivery: ProjectOrder is ${projectOrder?.status}`
            );
          }
        }
      }

      // 3. Accrue commission (if not already done)
      const whereClause = deliveryNote.subOrderId
        ? { subOrderId: deliveryNote.subOrderId }
        : { projectOrderId: deliveryNote.projectOrderId };

      let commissionRecord = await tx.commissionRecord.findFirst({
        where: whereClause,
      });

      if (!commissionRecord && deliveryNote.projectOrderId) {
        // ProjectOrder-backed note with no prior commission: defer to the
        // project-order accrual path after this transaction commits. It is
        // idempotent and opens its own transaction, so it must not run nested
        // here. Mirrors project-orders.service triggerCommissionAccrual.
        needsProjectOrderAccrual = true;
      } else if (!commissionRecord) {
        commissionRecord = await this.accrueCommission(
          tx,
          deliveryNote.subOrder
        );

        // Link commission to delivery note
        await tx.deliveryNote.update({
          where: { id: deliveryNoteId },
          data: { commissionRecordId: commissionRecord.id },
        });

        this.logger.log(
          `Commission accrued: ${commissionRecord.margin} EGP for SubOrder ${deliveryNote.subOrderId}`
        );
      } else {
        // Reference label for logs/ledger descriptions. Delivery notes belong
        // to either a SubOrder or a ProjectOrder, so derive the label from
        // whichever id is present (subOrderId is null for ProjectOrder notes).
        const orderRef = deliveryNote.subOrderId
          ? `SubOrder ${deliveryNote.subOrderId.slice(0, 8)}...`
          : `ProjectOrder ${deliveryNote.projectOrderId?.slice(0, 8)}...`;

        // Link existing commission to delivery note
        await tx.deliveryNote.update({
          where: { id: deliveryNoteId },
          data: { commissionRecordId: commissionRecord.id },
        });

        // Check if ledger entry exists for this commission record
        const existingLedgerEntry = await tx.commissionLedgerEntry.findFirst({
          where: {
            commissionRecordId: commissionRecord.id,
            entryType: 'ACCRUED',
          },
        });

        // If no ledger entry exists, create one (for backfill scenario)
        if (!existingLedgerEntry) {
          const traderProfile = await tx.traderProfile.findUnique({
            where: { id: commissionRecord.traderId },
            select: { commissionBalance: true },
          });

          // Get the last ledger entry to determine balance before — under the
          // trader row lock so a concurrent ledger writer cannot fork the chain.
          await lockTraderLedger(tx, commissionRecord.traderId);
          const lastEntry = await tx.commissionLedgerEntry.findFirst({
            where: { traderId: commissionRecord.traderId },
            orderBy: { createdAt: 'desc' },
          });

          const balanceBefore = toDecimal(
            lastEntry?.balanceAfter ?? traderProfile?.commissionBalance ?? 0
          );
          const balanceAfter = round2(balanceBefore.plus(commissionRecord.margin));

          // Update trader balance if it's not already updated. Atomic
          // increment — an absolute write of balanceAfter would clobber any
          // concurrent ledger activity that landed since we read the balance.
          if (
            traderProfile &&
            toDecimal(traderProfile.commissionBalance).minus(balanceAfter).abs().gt(0.01)
          ) {
            await tx.traderProfile.update({
              where: { id: commissionRecord.traderId },
              data: {
                commissionBalance: { increment: commissionRecord.margin },
              },
            });
          }

          // Create ledger entry
          await tx.commissionLedgerEntry.create({
            data: {
              traderId: commissionRecord.traderId,
              entryType: 'ACCRUED',
              amount: commissionRecord.margin,
              balanceBefore,
              balanceAfter,
              commissionRecordId: commissionRecord.id,
              description: `Commission accrued for ${orderRef}`,
              createdAt: await nextLedgerTimestamp(tx, commissionRecord.traderId),
            },
          });

          this.logger.log(
            `Created missing ledger entry for existing commission record ${commissionRecord.id}`
          );
        }

        this.logger.warn(
          `Commission already exists for ${orderRef}, linked to delivery note`
        );
      }

      return { updatedNote, commissionRecord };
    });

    // ProjectOrder-backed note with no prior commission: accrue from the
    // project margin now that the project order is DELIVERED. This method is
    // idempotent and manages its own transaction (it also links the commission
    // record to the delivery note).
    if (needsProjectOrderAccrual && deliveryNote.projectOrderId) {
      const commissionRecord =
        await this.commissionService.accrueProjectOrderCommission(
          deliveryNote.projectOrderId
        );
      if (commissionRecord) {
        result.commissionRecord = commissionRecord;
        this.logger.log(
          `Commission accrued: ${toNumber(commissionRecord.margin)} EGP for ProjectOrder ${deliveryNote.projectOrderId}`
        );
      }
    }

    if (result.commissionRecord?.traderId) {
      await this.commissionService.checkCreditLimit(result.commissionRecord.traderId);
    }

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} confirmed by ${caller.id}`
    );

    return result;
  }

  /**
   * Accrue commission for a SubOrder
   * Internal method called during delivery confirmation. Delegates to the one
   * shared sub-order accrual (CommissionService.accrueSubOrderInTx): same row
   * lock + accrual flag, same single-margin dues, same held-money payable and
   * trader ledger lock — so this path can never drift from the DELIVERED one.
   */
  private async accrueCommission(tx: any, subOrder: any) {
    const { record } = await this.commissionService.accrueSubOrderInTx(tx, subOrder.id);
    if (!record) {
      throw new BadRequestException(
        `SubOrder ${subOrder.id} is flagged commissionAccrued but has no commission record — investigate before re-accruing`
      );
    }
    return record;
  }

  /**
   * Reject delivery
   * Use case: Customer disputes delivery or items damaged
   */
  /**
   * Admin: confirm a DELIVERED sub-order was received, as ADMIN_OVERRIDE.
   * That confirmation type is what releases the supplier's held money early
   * (CommissionService.unreleasedSubOrderPayables). Works whether the supplier
   * issued no note, a pending one, or one it already confirmed itself
   * (VENDOR_CLICK / AUTO). Idempotent once CLIENT_ACK or ADMIN_OVERRIDE.
   */
  async adminConfirmSubOrderDelivery(
    subOrderId: string,
    caller: { id: string; role: string },
    reason: string
  ) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: { status: true, traderId: true },
    });
    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }
    if (subOrder.status !== SubOrderStatus.DELIVERED || !subOrder.traderId) {
      throw new BadRequestException(
        `Only a delivered sub-order can be confirmed (current: ${subOrder.status})`
      );
    }

    let note = await this.prisma.deliveryNote.findUnique({ where: { subOrderId } });
    if (!note) {
      note = await this.createDeliveryNote({ subOrderId, traderId: subOrder.traderId });
    }
    const audit = `Admin override: ${reason}`;

    if (note.status === DeliveryNoteStatus.REJECTED) {
      throw new BadRequestException("This delivery note was rejected; resolve it before confirming");
    }
    if (note.status === DeliveryNoteStatus.PENDING) {
      const { updatedNote } = await this.confirmDelivery(
        note.id,
        DeliveryConfirmationType.ADMIN_OVERRIDE,
        caller,
        audit
      );
      return updatedNote;
    }
    if (
      note.confirmationType === DeliveryConfirmationType.CLIENT_ACK ||
      note.confirmationType === DeliveryConfirmationType.ADMIN_OVERRIDE
    ) {
      return note;
    }
    // Already confirmed by the supplier or the timeout: keep confirmedAt/By,
    // upgrade the confirmation to the admin's.
    return this.prisma.deliveryNote.update({
      where: { id: note.id },
      data: {
        confirmationType: DeliveryConfirmationType.ADMIN_OVERRIDE,
        notes: note.notes ? `${note.notes}\n${audit}` : audit,
      },
    });
  }

  async rejectDelivery(
    deliveryNoteId: string,
    reason: string,
    caller: { id: string; role: string }
  ) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id: deliveryNoteId },
      include: {
        subOrder: {
          include: {
            order: { select: { userId: true } },
          },
        },
        projectOrder: {
          select: { userId: true, status: true, traderId: true },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${deliveryNoteId} not found`);
    }

    await this.assertDeliveryNoteAccess(deliveryNote, caller);

    // ✅ Validate status
    if (deliveryNote.status === DeliveryNoteStatus.CONFIRMED) {
      throw new BadRequestException(
        "Cannot reject a confirmed delivery note (use admin override if needed)"
      );
    }

    // Update delivery note
    const updatedNote = await this.prisma.deliveryNote.update({
      where: { id: deliveryNoteId },
      data: {
        status: DeliveryNoteStatus.REJECTED,
        notes: `REJECTED: ${reason}\n${deliveryNote.notes || ""}`,
        confirmedBy: caller.id,
        confirmedAt: new Date(),
      },
    });

    // Deliberately does NOT touch the sub-order. Flipping it to REJECTED here
    // (the old behaviour) skipped stock restore, reassignment and order-status
    // recomputation, stranding the goods. A disputed delivery is resolved by an
    // admin through the sub-order flows (reschedule / cancel), which do all of
    // that. Suppliers can no longer reach this route (admin-only).

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} rejected: ${reason}`
    );

    return updatedNote;
  }

  /**
   * Get delivery note by ID
   */
  async getDeliveryNote(id: string) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id },
      include: {
        subOrder: {
          include: {
            order: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                  },
                },
              },
            },
            trader: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                  },
                },
              },
            },
          },
        },
        projectOrder: {
          select: {
            userId: true,
            traderId: true,
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        commissionRecord: {
          select: {
            id: true,
            margin: true,
            status: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${id} not found`);
    }

    return deliveryNote;
  }

  /** Authorized fetch used by request handlers. */
  async getDeliveryNoteForUser(id: string, userId?: string, userRole?: string) {
    const note = await this.getDeliveryNote(id);
    if (userId && userRole) {
      await this.assertDeliveryNoteAccess(note, { id: userId, role: userRole });
    }
    if (userRole === "TRADER") return this.toTraderDeliveryNoteView(note);
    if (userRole === "CUSTOMER") return this.toCustomerDeliveryNoteView(note);
    return note;
  }

  /** A delivery note as the customer may see it: no supplier prices or platform margin. */
  toCustomerDeliveryNoteView(note: any) {
    if (!note) return note;
    const so = note.subOrder;
    const strip = (obj: any, keys: string[]) =>
      obj ? Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k))) : obj;
    // Customers only ever see Montra: the supplier identity and every
    // internal cost field go too (redactDeliveryNoteForCustomer).
    return this.redactDeliveryNoteForCustomer({
      ...note,
      subOrder: so
        ? {
            ...strip(so, ["internalPrice", "adminMargin", "commissionRate", "commissionAmount", "commissionAccrued", "trader"]),
            order: strip(so.order, ["internalSupplierPrice", "adminMargin"]),
          }
        : so,
    });
  }

  /**
   * A delivery note as its supplier may see it: no customer-facing totals, no
   * platform margin (sub-order adminMargin, order margins, commission margin),
   * no customer email. Money is expressed as supplierView — what the supplier
   * is owed and what to collect at the door. Admins get the full note.
   */
  toTraderDeliveryNoteView(note: any) {
    if (!note) return note;
    const so = note.subOrder;
    const order = so?.order;
    const { email: _customerEmail, ...customerDetails } =
      note.customerDetails && typeof note.customerDetails === "object" ? note.customerDetails : ({} as any);
    return {
      ...note,
      customerDetails: note.customerDetails && typeof note.customerDetails === "object" ? customerDetails : note.customerDetails,
      subOrder: so
        ? {
            id: so.id,
            orderId: so.orderId,
            traderId: so.traderId,
            status: so.status,
            internalPrice: so.internalPrice,
            shippingCost: so.shippingCost,
            assignedAt: so.assignedAt,
            shippedAt: so.shippedAt,
            deliveredAt: so.deliveredAt,
            createdAt: so.createdAt,
            updatedAt: so.updatedAt,
            order: order
              ? {
                  id: order.id,
                  orderNumber: order.orderNumber,
                  status: order.status,
                  paymentMethod: order.paymentMethod,
                  depositStatus: order.depositStatus,
                  notes: order.notes,
                  shippingAddress: toSupplierAddress(order.shippingAddress, { phone: true }),
                  createdAt: order.createdAt,
                  user: order.user ? { name: order.user.name, phone: order.user.phone } : null,
                }
              : null,
            trader: so.trader
              ? { id: so.trader.id, companyName: so.trader.companyName }
              : undefined,
            supplierView: order ? computeSupplierView({ subOrder: so, order }) : null,
          }
        : so,
      projectOrder: note.projectOrder
        ? {
            id: note.projectOrder.id,
            orderNumber: note.projectOrder.orderNumber,
            status: note.projectOrder.status,
            userId: note.projectOrder.userId,
            traderId: note.projectOrder.traderId,
            shippingAddress: toSupplierAddress(note.projectOrder.shippingAddress, { phone: true }),
            user: note.projectOrder.user
              ? { name: note.projectOrder.user.name, phone: note.projectOrder.user.phone }
              : undefined,
          }
        : note.projectOrder,
      vendor: note.vendor
        ? { id: note.vendor.id, companyName: note.vendor.companyName }
        : note.vendor,
      commissionRecord: note.commissionRecord
        ? { id: note.commissionRecord.id, status: note.commissionRecord.status }
        : null,
    };
  }

  /** Authorized HTML render — enforces ownership before generating the document. */
  async generateDeliveryNoteHTMLForUser(
    id: string,
    userId?: string,
    userRole?: string
  ): Promise<string> {
    const note = await this.getDeliveryNote(id);
    if (userId && userRole) {
      await this.assertDeliveryNoteAccess(note, { id: userId, role: userRole });
    }
    // Only the customer's own role gets the redacted, Montra-branded copy —
    // trader/admin (and any undefined/legacy caller) keep the real supplier.
    const audience: "CUSTOMER" | "INTERNAL" =
      userRole === "CUSTOMER" ? "CUSTOMER" : "INTERNAL";
    return this.generateDeliveryNoteHTML(id, audience);
  }

  /**
   * Get delivery note by SubOrder ID
   */
  async getDeliveryNoteBySubOrder(subOrderId: string, userRole?: string) {
    const deliveryNote = await this.prisma.deliveryNote.findFirst({
      where: { subOrderId },
      include: {
        subOrder: {
          include: {
            order: {
              include: {
                user: { select: SAFE_USER_SELECT },
              },
            },
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        commissionRecord: {
          select: {
            id: true,
            margin: true,
            status: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException("Delivery note not found for this SubOrder");
    }

    if (userRole === "TRADER") return this.toTraderDeliveryNoteView(deliveryNote);
    if (userRole === "CUSTOMER") return this.toCustomerDeliveryNoteView(deliveryNote);
    return deliveryNote;
  }

  /**
   * Get delivery note by ProjectOrder ID
   */
  async getDeliveryNoteByProjectOrder(projectOrderId: string) {
    const deliveryNote = await this.prisma.deliveryNote.findFirst({
      where: { projectOrderId },
      include: {
        projectOrder: {
          include: {
            user: { select: SAFE_USER_SELECT },
            trader: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            },
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        commissionRecord: {
          select: {
            id: true,
            margin: true,
            status: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException("Delivery note not found for this ProjectOrder");
    }

    return deliveryNote;
  }

  /**
   * List delivery notes with filters
   */
  async listDeliveryNotes(filters: {
    status?: DeliveryNoteStatus;
    traderId?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    const {
      status,
      traderId,
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = filters;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (traderId) {
      where.deliveredBy = traderId;
    }

    if (startDate || endDate) {
      where.deliveredAt = {};
      if (startDate) where.deliveredAt.gte = startDate;
      if (endDate) where.deliveredAt.lte = endDate;
    }

    const [data, total] = await Promise.all([
      this.prisma.deliveryNote.findMany({
        where,
        include: {
          subOrder: true,
          vendor: {
            select: {
              id: true,
              companyName: true,
            },
          },
          commissionRecord: {
            select: {
              id: true,
              margin: true,
              status: true,
            },
          },
        },
        orderBy: { deliveredAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.deliveryNote.count({ where }),
    ]);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Auto-confirm pending deliveries after timeout
   * Use case: Cron job that runs daily to auto-confirm deliveries after 48 hours
   */
  async autoConfirmPendingDeliveries(timeoutHours: number = 48) {
    const cutoffDate = new Date(Date.now() - timeoutHours * 60 * 60 * 1000);

    const pendingNotes = await this.prisma.deliveryNote.findMany({
      where: {
        status: DeliveryNoteStatus.PENDING,
        deliveredAt: {
          lt: cutoffDate,
        },
      },
    });

    this.logger.log(
      `Auto-confirming ${pendingNotes.length} pending deliveries older than ${timeoutHours} hours`
    );

    const results = [];
    for (const note of pendingNotes) {
      try {
        const result = await this.confirmDelivery(
          note.id,
          DeliveryConfirmationType.AUTO,
          { id: 'system', role: 'ADMIN' },
          `Auto-confirmed after ${timeoutHours} hour timeout`
        );
        results.push(result);
      } catch (error: any) {
        this.logger.error(
          `Failed to auto-confirm delivery note ${note.deliveryNoteNumber}: ${error.message}`
        );
      }
    }

    return {
      confirmed: results.length,
      failed: pendingNotes.length - results.length,
    };
  }

  /**
   * Get delivery notes summary for a trader
   */
  async getTraderSummary(traderId: string, startDate?: Date, endDate?: Date) {
    const where: any = {
      deliveredBy: traderId,
    };

    if (startDate || endDate) {
      where.deliveredAt = {};
      if (startDate) where.deliveredAt.gte = startDate;
      if (endDate) where.deliveredAt.lte = endDate;
    }

    const [total, pending, confirmed, rejected] = await Promise.all([
      this.prisma.deliveryNote.count({ where }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.PENDING },
      }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.CONFIRMED },
      }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.REJECTED },
      }),
    ]);

    // Get total commission from confirmed deliveries
    const confirmedNotes = await this.prisma.deliveryNote.findMany({
      where: { ...where, status: DeliveryNoteStatus.CONFIRMED },
      include: {
        commissionRecord: {
          select: { margin: true },
        },
      },
    });

    const totalCommission = toNumber(
      confirmedNotes.reduce(
        (acc, note) => acc.plus(note.commissionRecord?.margin ?? 0),
        toDecimal(0)
      )
    );

    return {
      traderId,
      summary: {
        total,
        pending,
        confirmed,
        rejected,
        totalCommission,
      },
    };
  }

  /**
   * Generate HTML for delivery note.
   *
   * `audience` defaults to "CUSTOMER" (the redacted, Montra-branded supplier
   * block) — the fail-safe direction. A caller that forgets to pass it degrades
   * to hiding the supplier from whoever it renders for, never to leaking the
   * supplier's identity to a customer. Every internal (trader/admin) call site
   * passes "INTERNAL" explicitly.
   */
  async generateDeliveryNoteHTML(
    id: string,
    audience: "CUSTOMER" | "INTERNAL" = "CUSTOMER"
  ): Promise<string> {
    const deliveryNote = await this.getDeliveryNote(id);

    // Check if this is a ProjectOrder delivery note
    if (deliveryNote.projectOrderId) {
      return this.generateProjectOrderDeliveryNoteHTML(deliveryNote.projectOrderId, audience);
    }
    
    // Handle SubOrder delivery note
    const subOrder = deliveryNote.subOrder;
    if (!subOrder) {
      throw new NotFoundException('SubOrder not found for delivery note');
    }
    const order = subOrder.order;

    // Parse items
    let items: Array<{
      itemId?: string;
      itemName: string;
      quantity: number;
      unit?: string;
    }> = [];

    if (deliveryNote.items) {
      if (typeof deliveryNote.items === "string") {
        try {
          items = deliveryNote.items ? JSON.parse(deliveryNote.items) : [];
        } catch (e) {
          items = [];
        }
      } else if (Array.isArray(deliveryNote.items)) {
        items = deliveryNote.items as Array<{
          itemId?: string;
          itemName: string;
          quantity: number;
          unit?: string;
        }>;
      }
    }

    // Parse customer details
    let customerDetails: {
      name: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
    } = {
      name: "",
      email: "",
      phone: "",
    };

    if (deliveryNote.customerDetails) {
      if (typeof deliveryNote.customerDetails === "string") {
        try {
          customerDetails = deliveryNote.customerDetails
            ? JSON.parse(deliveryNote.customerDetails)
            : customerDetails;
        } catch (e) {
          // Use default
        }
      } else if (typeof deliveryNote.customerDetails === "object") {
        customerDetails = deliveryNote.customerDetails as any;
      }
    }

    // Get company information from settings
    const companyInfo = await this.settingsService.getCompanyInfo();

    const statusText =
      deliveryNote.status === DeliveryNoteStatus.CONFIRMED
        ? "مؤكد"
        : deliveryNote.status === DeliveryNoteStatus.REJECTED
        ? "مرفوض"
        : "قيد الانتظار";

    // Build header with company logo
    // Montra brand mark (inline SVG) — always present, crisp at any size.
    const logoHtml = `<div style="margin-bottom:10px;">${montraMarkSvg(54)}</div>`;

    // Helper to format currency
    const formatCurrency = (amount) => {
      return new Intl.NumberFormat("ar-EG", {
        style: "currency",
        currency: "EGP",
        minimumFractionDigits: 2
      }).format(amount);
    };

    // Helper to format address
    const formatAddress = (address: any): string => {
      if (!address) return "غير متوفر";
      if (typeof address === "string") return address;
      if (typeof address === "object") {
        const parts = [
          address.street,
          address.city,
          address.governorate,
          address.postalCode,
        ].filter(Boolean);
        return parts.join(", ") || "غير متوفر";
      }
      return "غير متوفر";
    };

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>إذن تسليم - ${deliveryNote.deliveryNoteNumber}</title>
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js" integrity="sha384-tOUygabpHGzWXpKv3qJM5f9tSgU6p5f4ooCayrNDwzm3/3/CDMzgHMLQZiMMGghV" crossorigin="anonymous"></script>
  <style>
    :root {
      --primary: #16213F; /* Deep Midnight Blue - Formal */ /* Montra navy */
      --secondary: #64748b; /* Slate Gray - Subtle text */
      --border: #e2e8f0;    /* Light Gray - Borders */
      --bg-header: #f8fafc; /* Very light blue-gray for headers */
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Tajawal', sans-serif;
      background: #f1f5f9;
      color: #334155;
      font-size: 13px;
      line-height: 1.5;
      direction: rtl;
      -webkit-print-color-adjust: exact;
    }

    .page {
      background: white;
      width: 210mm;
      min-height: 297mm;
      margin: 20px auto;
      padding: 40px;
      position: relative;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }

    /* --- Header --- */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 40px;
      padding-bottom: 20px;
      border-bottom: 2px solid var(--primary);
    }

    .header-branding {
      flex: 1;
    }

    .logo-img {
      height: 60px;
      object-fit: contain;
      margin-bottom: 10px;
      display: block;
    }

    .company-title {
      font-size: 18px;
      font-weight: 800;
      color: var(--primary);
    }

    .header-details {
      text-align: left;
    }

    .doc-title {
      font-size: 26px;
      font-weight: 800;
      color: var(--primary);
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 10px;
    }

    .meta-data {
      display: grid;
      grid-template-columns: auto auto;
      gap: 5px 15px;
      justify-content: end;
      font-size: 12px;
    }

    .meta-label { color: var(--secondary); font-weight: 500; }
    .meta-val { color: var(--primary); font-weight: 700; }

    /* --- Three Column Grid for Info --- */
    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 30px;
      margin-bottom: 40px;
    }

    .info-box h3 {
      font-size: 11px;
      text-transform: uppercase;
      color: var(--secondary);
      letter-spacing: 0.5px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 8px;
      margin-bottom: 12px;
      font-weight: 700;
    }

    .info-content p {
      margin-bottom: 4px;
      font-size: 13px;
    }

    .info-content strong {
      color: var(--primary);
      font-weight: 700;
    }

    .info-sub {
      display: block;
      font-size: 12px;
      color: var(--secondary);
      margin-top: 2px;
    }

    /* --- Table --- */
    .table-wrapper {
      margin-bottom: 30px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    thead th {
      background-color: var(--primary);
      color: white;
      text-align: right;
      padding: 12px;
      font-weight: 500;
      font-size: 12px;
    }

    tbody td {
      padding: 12px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }

    tbody tr:last-child td {
      border-bottom: 2px solid var(--primary);
    }

    /* --- Totals & Notes Layout --- */
    .footer-layout {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 40px;
    }

    .notes-section {
      flex: 1;
      margin-left: 40px;
      padding: 15px;
      background-color: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 4px;
    }

    .notes-title {
      font-size: 12px;
      font-weight: 700;
      color: var(--primary);
      margin-bottom: 5px;
    }

    .notes-text {
      font-size: 12px;
      color: var(--secondary);
    }

    .totals-section {
      width: 300px;
    }

    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid var(--border);
    }

    .total-row.final {
      border-bottom: none;
      border-top: 2px solid var(--primary);
      margin-top: 5px;
      padding-top: 10px;
    }

    .total-label { color: var(--secondary); font-size: 13px; }
    .total-value { color: var(--primary); font-weight: 700; font-size: 14px; }
    
    .final .total-label { font-size: 15px; font-weight: 700; color: var(--primary); }
    .final .total-value { font-size: 18px; font-weight: 800; }

    /* --- Signature Section --- */
    .signature-section {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 40px;
      margin: 40px 0;
      padding-top: 30px;
      border-top: 2px solid var(--border);
    }

    .signature-box {
      text-align: center;
    }

    .signature-box p {
      margin-bottom: 40px;
      font-weight: 700;
      color: var(--primary);
      font-size: 13px;
    }

    .signature-line {
      border-top: 2px solid var(--primary);
      padding-top: 5px;
      font-size: 11px;
      color: var(--secondary);
      margin-top: 30px;
    }

    /* --- Footer --- */
    .document-footer {
      position: absolute;
      bottom: 40px;
      left: 40px;
      right: 40px;
      text-align: center;
      border-top: 1px solid var(--border);
      padding-top: 20px;
    }

    #barcode { height: 40px; margin-bottom: 10px; }
    
    .footer-info {
      font-size: 11px;
      color: var(--secondary);
    }

    @media print {
      body { background: none; margin: 0; }
      .page { box-shadow: none; margin: 0; width: 100%; border: none; padding: 20px; }
      thead th { -webkit-print-color-adjust: exact; background-color: var(--primary) !important; }
    }
  </style>
</head>
<body>

  <div class="page">
    
    <header class="header">
      <div class="header-branding">
        ${logoHtml}
        <div class="company-title">${escapeHtml(companyInfo.name)}</div>
        <div class="info-sub" style="margin-top:5px;">
          ${companyInfo.phone ? `${escapeHtml(companyInfo.phone)} &bull; ` : ''} ${escapeHtml(companyInfo.email || '')}
        </div>
      </div>

      <div class="header-details">
        <div class="doc-title">إذن التسليم</div>
        <div class="meta-data">
          <span class="meta-val">${deliveryNote.deliveryNoteNumber}</span> <span class="meta-label">رقم إذن التسليم</span>
          <span class="meta-val">${order.orderNumber}</span> <span class="meta-label">رقم الطلب</span>
          <span class="meta-val">${new Date(deliveryNote.deliveredAt || deliveryNote.createdAt).toLocaleDateString("ar-EG")}</span> <span class="meta-label">تاريخ الإصدار</span>
        </div>
      </div>
    </header>

    <div class="info-grid">
      
      <div class="info-box">
        <h3>بيانات العميل</h3>
        <div class="info-content">
          <p><strong>${escapeHtml(customerDetails.name || (order.user ? order.user.name : "غير متوفر"))}</strong></p>
          <p class="info-sub">${escapeHtml(customerDetails.phone || (order.user ? order.user.phone : ""))}</p>
          ${audience === "CUSTOMER" ? `<p class="info-sub">${escapeHtml(customerDetails.email || (order.user ? order.user.email : ""))}</p>` : ""}
          <p style="margin-top: 8px; font-size: 12px;">
            ${escapeHtml(customerDetails.address || formatAddress(order.shippingAddress) || "غير متوفر")}
          </p>
        </div>
      </div>

      <div class="info-box">
        <h3>معلومات التسليم</h3>
        <div class="info-content">
          <p><span style="color:var(--secondary)">الحالة:</span></p>
          <p><strong>${statusText}</strong></p>
          
          <div style="margin-top: 10px;">
             <p><span style="color:var(--secondary)">تاريخ التسليم:</span></p>
             <p><strong>${deliveryNote.deliveredAt ? new Date(deliveryNote.deliveredAt).toLocaleDateString("ar-EG") : new Date().toLocaleDateString("ar-EG")}</strong></p>
          </div>
        </div>
      </div>

      ${this.renderSupplierBlock(subOrder.trader, audience, companyInfo)}

    </div>

    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th style="width: 60%">تفاصيل المنتج</th>
            <th style="width: 20%">كود الصنف (SKU)</th>
            <th style="width: 20%; text-align: center;">الكمية</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item) => `
            <tr>
              <td>
                <strong>${escapeHtml(item.itemName)}</strong>
              </td>
              <td style="font-family: monospace; color: var(--secondary);">${item.itemId ? item.itemId.slice(0, 8) : "N/A"}</td>
              <td style="text-align: center; font-weight: bold;">${item.quantity} ${escapeHtml(item.unit || "قطعة")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="signature-section">
      <div class="signature-box">
        <p>توقيع المستلم</p>
        <div class="signature-line">الاسم والتوقيع</div>
      </div>
      <div class="signature-box">
        <p>توقيع المورد</p>
        <div class="signature-line">الاسم والتوقيع</div>
      </div>
    </div>

    ${deliveryNote.notes && audience !== "CUSTOMER" ? `
    <div class="footer-layout">
      <div class="notes-section">
        <div class="notes-title">ملاحظات:</div>
        <div class="notes-text">
          ${escapeHtml(deliveryNote.notes)}
        </div>
      </div>
    </div>
    ` : ''}

    <div class="document-footer">
      <svg id="barcode"></svg>
      <div class="footer-info">
        <p>${escapeHtml(companyInfo.address || '')}</p>
        <p>تم إصدار هذا المستند إلكترونياً من خلال نظام ${escapeHtml(companyInfo.name)}</p>
      </div>
    </div>

  </div>

  <script>
    function generateBarcode() {
      try {
        if (typeof JsBarcode !== 'undefined') {
          JsBarcode("#barcode", "${deliveryNote.deliveryNoteNumber}", {
            format: "CODE128",
            width: 1.5,
            height: 35,
            displayValue: false, 
            lineColor: "#334155",
            margin: 0
          });
        }
      } catch(e) { console.error("Barcode error", e); }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', generateBarcode);
    } else {
      generateBarcode();
    }
  </script>
</body>
</html>
`;
    return html;
  }

  /**
   * Generate HTML for ProjectOrder delivery note
   */
  async generateProjectOrderDeliveryNoteHTML(
    projectOrderId: string,
    audience: "CUSTOMER" | "INTERNAL" = "CUSTOMER"
  ): Promise<string> {
    // Get delivery note for project order
    const deliveryNote = await this.prisma.deliveryNote.findFirst({
      where: { projectOrderId },
      include: {
        projectOrder: {
          include: {
            items: {
              include: {
                item: true,
              },
            },
            user: { select: SAFE_USER_SELECT },
            trader: {
              include: {
                user: { select: SAFE_USER_SELECT },
              },
            },
            project: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note not found for ProjectOrder ${projectOrderId}`);
    }

    const projectOrder = deliveryNote.projectOrder;
    if (!projectOrder) {
      throw new NotFoundException('ProjectOrder not found');
    }

    // Parse items from delivery note
    let items: Array<{
      itemId?: string;
      itemName: string;
      quantity: number;
      unit?: string;
    }> = [];

    if (deliveryNote.items) {
      if (typeof deliveryNote.items === "string") {
        try {
          items = JSON.parse(deliveryNote.items);
        } catch (e) {
          items = [];
        }
      } else if (Array.isArray(deliveryNote.items)) {
        items = deliveryNote.items as any;
      }
    }

    // Parse customer details
    let customerDetails: {
      name: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
    } = {
      name: "",
      email: "",
      phone: "",
    };

    if (deliveryNote.customerDetails) {
      if (typeof deliveryNote.customerDetails === "string") {
        try {
          customerDetails = JSON.parse(deliveryNote.customerDetails);
        } catch (e) {
          // Use default
        }
      } else if (typeof deliveryNote.customerDetails === "object") {
        customerDetails = deliveryNote.customerDetails as any;
      }
    }

    // Get company information from settings
    const companyInfo = await this.settingsService.getCompanyInfo();

    const statusText = deliveryNote.status === DeliveryNoteStatus.CONFIRMED
      ? "مؤكد"
      : deliveryNote.status === DeliveryNoteStatus.REJECTED
      ? "مرفوض"
      : "قيد الانتظار";

    // Build header with company logo
    // Montra brand mark (inline SVG) — always present, crisp at any size.
    const logoHtml = `<div style="margin-bottom:10px;">${montraMarkSvg(54)}</div>`;

    // Helper to format address
    const formatAddress = (address: any): string => {
      if (!address) return "غير متوفر";
      if (typeof address === "string") return address;
      if (typeof address === "object") {
        const parts = [
          address.street,
          address.city,
          address.governorate,
          address.postalCode,
        ].filter(Boolean);
        return parts.join(", ") || "غير متوفر";
      }
      return "غير متوفر";
    };

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>إذن تسليم - ${deliveryNote.deliveryNoteNumber}</title>
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js" integrity="sha384-tOUygabpHGzWXpKv3qJM5f9tSgU6p5f4ooCayrNDwzm3/3/CDMzgHMLQZiMMGghV" crossorigin="anonymous"></script>
  <style>
    :root {
      --primary: #16213F; /* Montra navy */
      --secondary: #64748b;
      --border: #e2e8f0;
      --bg-header: #f8fafc;
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Tajawal', sans-serif;
      background: #f1f5f9;
      color: #334155;
      font-size: 13px;
      line-height: 1.5;
      direction: rtl;
      -webkit-print-color-adjust: exact;
    }

    .page {
      background: white;
      width: 210mm;
      min-height: 297mm;
      margin: 20px auto;
      padding: 40px;
      position: relative;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 40px;
      padding-bottom: 20px;
      border-bottom: 2px solid var(--primary);
    }

    .header-branding {
      flex: 1;
    }

    .logo-img {
      height: 60px;
      object-fit: contain;
      margin-bottom: 10px;
      display: block;
    }

    .company-title {
      font-size: 18px;
      font-weight: 800;
      color: var(--primary);
    }

    .header-details {
      text-align: left;
    }

    .doc-title {
      font-size: 26px;
      font-weight: 800;
      color: var(--primary);
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 10px;
    }

    .meta-data {
      display: grid;
      grid-template-columns: auto auto;
      gap: 5px 15px;
      justify-content: end;
      font-size: 12px;
    }

    .meta-label { color: var(--secondary); font-weight: 500; }
    .meta-val { color: var(--primary); font-weight: 700; }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 30px;
      margin-bottom: 40px;
    }

    .info-box h3 {
      font-size: 11px;
      text-transform: uppercase;
      color: var(--secondary);
      letter-spacing: 0.5px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 8px;
      margin-bottom: 12px;
      font-weight: 700;
    }

    .info-content p {
      margin-bottom: 4px;
      font-size: 13px;
    }

    .info-content strong {
      color: var(--primary);
      font-weight: 700;
    }

    .info-sub {
      display: block;
      font-size: 12px;
      color: var(--secondary);
      margin-top: 2px;
    }

    .table-wrapper {
      margin-bottom: 30px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    thead th {
      background-color: var(--primary);
      color: white;
      text-align: right;
      padding: 12px;
      font-weight: 500;
      font-size: 12px;
    }

    tbody td {
      padding: 12px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }

    tbody tr:last-child td {
      border-bottom: 2px solid var(--primary);
    }

    .signature-section {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 40px;
      margin: 40px 0;
      padding-top: 30px;
      border-top: 2px solid var(--border);
    }

    .signature-box {
      text-align: center;
    }

    .signature-box p {
      margin-bottom: 40px;
      font-weight: 700;
      color: var(--primary);
      font-size: 13px;
    }

    .signature-line {
      border-top: 2px solid var(--primary);
      padding-top: 5px;
      font-size: 11px;
      color: var(--secondary);
      margin-top: 30px;
    }

    .notes-section {
      padding: 15px;
      background-color: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 4px;
      margin-bottom: 20px;
    }

    .notes-title {
      font-size: 12px;
      font-weight: 700;
      color: var(--primary);
      margin-bottom: 5px;
    }

    .notes-text {
      font-size: 12px;
      color: var(--secondary);
    }

    .document-footer {
      position: absolute;
      bottom: 40px;
      left: 40px;
      right: 40px;
      text-align: center;
      border-top: 1px solid var(--border);
      padding-top: 20px;
    }

    #barcode { height: 40px; margin-bottom: 10px; }
    
    .footer-info {
      font-size: 11px;
      color: var(--secondary);
    }

    @media print {
      body { background: none; margin: 0; }
      .page { box-shadow: none; margin: 0; width: 100%; border: none; padding: 20px; }
      thead th { -webkit-print-color-adjust: exact; background-color: var(--primary) !important; }
    }
  </style>
</head>
<body>

  <div class="page">
    
    <header class="header">
      <div class="header-branding">
        ${logoHtml}
        <div class="company-title">${escapeHtml(companyInfo.name)}</div>
        <div class="info-sub" style="margin-top:5px;">
          ${companyInfo.phone ? `${escapeHtml(companyInfo.phone)} &bull; ` : ''} ${escapeHtml(companyInfo.email || '')}
        </div>
      </div>

      <div class="header-details">
        <div class="doc-title">إذن التسليم</div>
        <div class="meta-data">
          <span class="meta-val">${deliveryNote.deliveryNoteNumber}</span> <span class="meta-label">رقم إذن التسليم</span>
          <span class="meta-val">${projectOrder.orderNumber}</span> <span class="meta-label">رقم الطلب</span>
          <span class="meta-val">${escapeHtml(projectOrder.project?.name || 'N/A')}</span> <span class="meta-label">اسم المشروع</span>
          <span class="meta-val">${new Date(deliveryNote.deliveredAt || deliveryNote.createdAt).toLocaleDateString("ar-EG")}</span> <span class="meta-label">تاريخ الإصدار</span>
        </div>
      </div>
    </header>

    <div class="info-grid">
      
      <div class="info-box">
        <h3>بيانات العميل</h3>
        <div class="info-content">
          <p><strong>${escapeHtml(customerDetails.name || (projectOrder.user ? projectOrder.user.name : "غير متوفر"))}</strong></p>
          <p class="info-sub">${escapeHtml(customerDetails.phone || (projectOrder.user ? projectOrder.user.phone : ""))}</p>
          ${audience === "CUSTOMER" ? `<p class="info-sub">${escapeHtml(customerDetails.email || (projectOrder.user ? projectOrder.user.email : ""))}</p>` : ""}
          <p style="margin-top: 8px; font-size: 12px;">
            ${escapeHtml(customerDetails.address || formatAddress(projectOrder.shippingAddress) || "غير متوفر")}
          </p>
        </div>
      </div>

      <div class="info-box">
        <h3>معلومات التسليم</h3>
        <div class="info-content">
          <p><span style="color:var(--secondary)">الحالة:</span></p>
          <p><strong>${statusText}</strong></p>
          
          <div style="margin-top: 10px;">
             <p><span style="color:var(--secondary)">تاريخ التسليم:</span></p>
             <p><strong>${deliveryNote.deliveredAt ? new Date(deliveryNote.deliveredAt).toLocaleDateString("ar-EG") : new Date().toLocaleDateString("ar-EG")}</strong></p>
          </div>
        </div>
      </div>

      ${this.renderSupplierBlock(projectOrder.trader, audience, companyInfo)}

    </div>

    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th style="width: 60%">تفاصيل المنتج</th>
            <th style="width: 20%">كود الصنف (SKU)</th>
            <th style="width: 20%; text-align: center;">الكمية</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item) => `
            <tr>
              <td>
                <strong>${escapeHtml(item.itemName)}</strong>
              </td>
              <td style="font-family: monospace; color: var(--secondary);">${item.itemId ? item.itemId.slice(0, 8) : "N/A"}</td>
              <td style="text-align: center; font-weight: bold;">${item.quantity} ${escapeHtml(item.unit || "قطعة")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="signature-section">
      <div class="signature-box">
        <p>توقيع المستلم</p>
        <div class="signature-line">الاسم والتوقيع</div>
      </div>
      <div class="signature-box">
        <p>توقيع المورد</p>
        <div class="signature-line">الاسم والتوقيع</div>
      </div>
    </div>

    ${deliveryNote.notes && audience !== "CUSTOMER" ? `
    <div class="notes-section">
      <div class="notes-title">ملاحظات:</div>
      <div class="notes-text">
        ${escapeHtml(deliveryNote.notes)}
      </div>
    </div>
    ` : ''}

    <div class="document-footer">
      <svg id="barcode"></svg>
      <div class="footer-info">
        <p>${escapeHtml(companyInfo.address || '')}</p>
        <p>تم إصدار هذا المستند إلكترونياً من خلال نظام ${escapeHtml(companyInfo.name)}</p>
      </div>
    </div>

  </div>

  <script>
    function generateBarcode() {
      try {
        if (typeof JsBarcode !== 'undefined') {
          JsBarcode("#barcode", "${deliveryNote.deliveryNoteNumber}", {
            format: "CODE128",
            width: 1.5,
            height: 35,
            displayValue: false, 
            lineColor: "#334155",
            margin: 0
          });
        }
      } catch(e) { console.error("Barcode error", e); }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', generateBarcode);
    } else {
      generateBarcode();
    }
  </script>
</body>
</html>
`;
    return html;
  }
}

