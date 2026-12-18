# Staging scenarios

Try the money and channel flows on **staging** (test.montralift.com), never on a laptop and never on production.

1. Deploy: fast-forward the `test` branch to the commit (`git push origin <sha>:refs/heads/test`); CI then "Build and Deploy" ship it to the `elevator-test` stack.
2. Tester accounts (idempotent; refuses anything that is not staging): copy `setup-testers.js` into `elevator-test-backend` and run it with `STAGING_PW` set. It prints the ids as JSON — save them as `ids.json`. Accounts are `<name>@staging.montralift.test` (admin, finance, customer, stranger, trader, trader2, factory, tech1–3); the password lives only in the operator's private file.
3. Run from any machine with Node 22: `STAGING_PW=… node scripts/staging/smoke.mjs ids.json`.

What it covers: the channels panel (6 channels OPEN, dry-run close of each), the managed market (request → masked live chat → invoice → wallet pay once → ship → release; bank receipt → finance confirms → dispute → refund; no trader identity reaches the customer), technicians (one-button close with the typed phrase → INSTANT job → 3-way accept race → report → pay Montra → automatic settlement into the technician's wallet → reopen), founding traders (admin only).

It leaves the market in OPEN mode and the technicians channel OPEN.
