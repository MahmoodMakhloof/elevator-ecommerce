import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createProjectOrder } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Delivery notes (src/delivery-notes/delivery-notes.controller.ts).
 *
 * Focused coverage for the GET /delivery-notes/:id ownership matrix — the
 * payload carries the customer's PII, so a trader may only read notes they
 * delivered (404 missing, 403 someone else's, admin allowed by the route).
 * The rest of the module's endpoints are covered in a follow-up batch; this
 * file is meant to be extended.
 */
describe('DeliveryNotes (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let traderA: TestActor; // owns the seeded delivery note
  let traderB: TestActor; // other trader (IDOR)
  let admin: TestActor;
  let customer: TestActor;

  let noteId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');

    // Seed a delivery note delivered by trader A (ProjectOrder-backed).
    const po = await createProjectOrder(prisma, {
      userId: customer.id,
      traderId: traderA.traderProfileId!,
      status: 'SHIPPED',
    });
    const note = await prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber: 'DN-2026-900001',
        projectOrderId: po.id,
        deliveredBy: traderA.traderProfileId!,
        deliveredAt: new Date(),
        status: 'PENDING',
        items: [{ itemId: NIL, itemName: 'Test Item', quantity: 1, unit: 'PCS' }],
        customerDetails: {
          name: 'Site Contact',
          address: '12 Test St',
          city: 'Cairo',
          phone: '01000000000',
        },
      },
    });
    noteId = note.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /delivery-notes/:id ownership matrix', () => {
    it('401: no token', async () => {
      await http().get(`${P}/delivery-notes/${noteId}`).expect(401);
    });

    it('200: the trader who delivered the note can read it', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.id).toBe(noteId);
      expect(res.body.deliveredBy).toBe(traderA.traderProfileId);
    });

    it('403 IDOR: another trader cannot read it (customer PII)', async () => {
      await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(traderB))
        .expect(403);
    });

    it('200: admin can read any delivery note', async () => {
      const res = await http()
        .get(`${P}/delivery-notes/${noteId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(noteId);
    });

    it('404: nonexistent note for the owner-checked trader path', async () => {
      await http()
        .get(`${P}/delivery-notes/${NIL}`)
        .set(auth(traderA))
        .expect(404);
    });

    it('404: nonexistent note for admin', async () => {
      await http().get(`${P}/delivery-notes/${NIL}`).set(auth(admin)).expect(404);
    });
  });
});
