import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { auth, TestActor } from './auth.helper';

const P = '/api/v1';

/** Name-matches a section called 'Cairo' — create it with createSection(prisma, { name: 'Cairo' }). */
export const TEST_SHIPPING_ADDRESS = {
  name: 'Buyer',
  street: '1 Test St',
  city: 'Cairo',
  governorate: 'Cairo',
  phone: '01000000000',
};

export interface OrderLine {
  itemId: string;
  quantity: number;
}

export interface PlaceOrderOptions {
  bankTransferAmount?: 'FULL' | 'DEPOSIT';
  shippingAddress?: Record<string, unknown>;
  /** Extra body fields (destinationSectionId, notes, …). */
  extra?: Record<string, unknown>;
}

/**
 * POST /orders the only way the API accepts now: a bank transfer, FULL by
 * default. The order comes back held (PENDING) until an admin confirms it.
 */
export function postOrder(
  app: INestApplication,
  customer: TestActor,
  items: OrderLine[] | any[],
  opts: PlaceOrderOptions = {},
) {
  return request(app.getHttpServer())
    .post(`${P}/orders`)
    .set(auth(customer))
    .send({
      items,
      paymentMethod: 'BANK_TRANSFER',
      bankTransferAmount: opts.bankTransferAmount ?? 'FULL',
      shippingAddress: opts.shippingAddress ?? TEST_SHIPPING_ADDRESS,
      ...(opts.extra ?? {}),
    });
}

/** The admin confirms the transfer arrived, releasing fulfillment. Throws on anything but 200. */
export async function confirmOrderPayment(app: INestApplication, admin: TestActor, orderId: string) {
  const res = await request(app.getHttpServer())
    .patch(`${P}/orders/${orderId}/deposit`)
    .set(auth(admin))
    .send({ action: 'CONFIRM' });
  if (res.status !== 200) {
    throw new Error(`confirmOrderPayment(${orderId}) → ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

/**
 * Place an order and confirm its payment: the replacement for the old "small
 * COD order that ships immediately". Sub-orders exist and are assigned when
 * this resolves.
 */
export async function placeConfirmedOrder(
  app: INestApplication,
  customer: TestActor,
  admin: TestActor,
  items: OrderLine[],
  opts: PlaceOrderOptions = {},
) {
  const res = await postOrder(app, customer, items, opts);
  if (res.status !== 201) {
    throw new Error(`placeConfirmedOrder → ${res.status} ${JSON.stringify(res.body)}`);
  }
  const settle = await confirmOrderPayment(app, admin, res.body.order.id);
  return { order: res.body.order, checkout: res.body, settle };
}
