# Portal demo videos

Narrated (Arabic captions) screen recordings of the real portals, for onboarding:

- `supplier-demo.ts`: account created by the platform → login → company settings →
  WhatsApp link → add a product → request a missing item → price everything with the
  Excel sheet → change prices and re-upload → an order from WhatsApp to delivery →
  settlement.
- `factory-demo.ts`: the same for a cabin factory, with its price list instead of Excel.

They run only against the isolated stack, never production:

```bash
scripts/ci/browser-stack.sh up
(cd backend && DATABASE_URL=mysql://root:testroot@127.0.0.1:3307/montra_test_browser \
  sh -c 'for s in seed-cabin-standard-catalog seed-cabin-catalog-content seed-cabin-studio; do node dist/prisma/$s.js; done')
e2e/demo/record.sh supplier   # → e2e/demo-out/supplier/supplier.mp4
e2e/demo/record.sh factory    # → e2e/demo-out/factory/factory.mp4
```

Each run creates its demo account; re-record on a fresh stack (or set `DEMO_SUFFIX`).
The WhatsApp card is served with a linked state inside the browser (the stack has no
WhatsApp gateway); the phone screens show the real message texts the platform sends.
