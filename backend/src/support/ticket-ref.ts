import { BadRequestException } from '@nestjs/common';
import { t } from '../i18n/i18n';

/**
 * What a support ticket is about (optional): one of the user's own orders,
 * part requests, technician jobs, tenders or cabin orders. Lets support open the
 * right record in one tap and lets the apps start a ticket from that page.
 */
export const TICKET_REF_TYPES = ['ORDER', 'PART_REQUEST', 'JOB', 'TENDER', 'CABIN_ORDER'] as const;
export type TicketRefType = (typeof TICKET_REF_TYPES)[number];

export interface TicketRef {
  type: TicketRefType;
  id: string;
}

type Finder = { findFirst: (args: any) => Promise<unknown> };
export interface TicketRefPrisma {
  order: Finder;
  partRequest: Finder;
  serviceJob: Finder;
  tender: Finder;
  cabinOrder: Finder;
}

/** The ownership query per type (the creator must own the record; a tender bidder may too). */
export function ownershipWhere(ref: TicketRef, userId: string): { model: keyof TicketRefPrisma; where: Record<string, unknown> } {
  switch (ref.type) {
    case 'ORDER':
      return { model: 'order', where: { id: ref.id, userId } };
    case 'PART_REQUEST':
      return { model: 'partRequest', where: { id: ref.id, userId } };
    case 'JOB':
      return { model: 'serviceJob', where: { id: ref.id, userId } };
    case 'TENDER':
      return { model: 'tender', where: { id: ref.id, OR: [{ customerId: userId }, { participants: { some: { userId } } }] } };
    case 'CABIN_ORDER':
      return { model: 'cabinOrder', where: { id: ref.id, userId } };
  }
}

/** Throws 400 SUPPORT_REF_INVALID unless the record exists and belongs to the user. */
export async function assertTicketRef(prisma: TicketRefPrisma, ref: TicketRef | null | undefined, userId: string, locale = 'ar'): Promise<TicketRef | null> {
  if (!ref) return null;
  const fail = () => new BadRequestException({ statusCode: 400, code: 'SUPPORT_REF_INVALID', message: t(locale, 'support.err.ref') });
  if (!(TICKET_REF_TYPES as readonly string[]).includes(ref.type) || typeof ref.id !== 'string' || !ref.id) throw fail();
  const { model, where } = ownershipWhere(ref, userId);
  const row = await prisma[model].findFirst({ where, select: { id: true } });
  if (!row) throw fail();
  return { type: ref.type, id: ref.id };
}
