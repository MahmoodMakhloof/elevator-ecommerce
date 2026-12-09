# Approvals queue («طابور الموافقات»)

One admin page (`/dashboard/approvals`) for every manual queue. It reuses the ops inbox sources (`backend/src/admin/ops-inbox.service.ts`, docs/OPS_INBOX.md) — one registry, no parallel system — and adds:

- **Review deadline**: `approvals.slaHours` (24). A queue whose oldest item is older is red.
- **Queue owner**: one admin (ADMIN or FINANCE) per queue (`approval_assignments`, item id `*`). Answers the review's «who reviews the approvals and how fast».
- **Daily digest**: one admin-inbox notification a day at `approvals.digestHour` (Cairo time) listing non-empty queues, overdue first. Off with `approvals.digestEnabled` = 0. Nothing is sent when nothing waits.

New queues added to the ops inbox for this: wallet top-up receipts, market subscription receipts, withdrawals, second-approval wallet entries, financial dispositions, referral review, deal rewards held/capped, deal rewards disputed after payment, pilot waitlist.

## Auto-rules

Money always stays manual (no auto-approval of receipts, top-ups, withdrawals or rewards).

One safe rule, off by default:

| Key | Effect |
| --- | --- |
| `approvals.autoHideReportedUsed` | When this many **different** people report one used listing, it is hidden until an admin reviews it (admin can unhide). 0 = off. Nothing is deleted, the seller is not penalised. |

Ordinary used listings already publish at once; safety-part listings keep their manual review (`usedMarket.safetyPolicy`).
