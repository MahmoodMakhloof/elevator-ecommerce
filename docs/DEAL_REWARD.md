# Deal confirmation reward («أكّد واكسب»)

The «اشتريت؟ من مين؟ بكام؟» answer is the success number of the open market, and people rarely answer it. A customer who **confirms buying from a trader whose number they revealed and rates that trader** gets a small wallet credit.

Off until `dealReward.amounts` has a country.

## Rules (`backend/src/ops/deal-reward-rules.ts`)

- Only open-market deals: `MarketDeal.market = OPEN`, `outcome = BOUGHT`, with a `traderId` the customer revealed on that request.
- The customer must have rated that trader on the same request, and the rating must count (`Review.excludedReason` null: not self, not the same phone).
- Paid `dealReward.holdHours` (72) after the answer, so the trader can say «ما تمتش» first. If they do, the reward is **held** for an admin.
- Once per request (`deal_confirm_rewards.requestId` unique; wallet `idempotencyKey = deal-reward:<requestId>`).
- `dealReward.monthlyCap` (5) per customer per calendar month (UTC); beyond it the reward is recorded as **capped**, an admin may still pay it.
- Only confirmations from the last `dealReward.windowDays` (14) count, so switching the programme on does not pay old deals.
- Never into a wallet of another currency (held). Amount is in the request country's currency.
- Wallet reason `DEAL_CONFIRM_REWARD`. Internal credit: left out of cash withdrawals unless `dealReward.withdrawable` = 1.
- A trader who says «ما تمتش» **after** payment flags the reward (`disputedAt`); nothing is taken back automatically — an admin decides (a debit is a normal manual wallet entry).

## Surfaces

- Web «اشتريت؟» sheet and the customer app deal sheet show the promise when the country has an amount (`GET /public/deal-reward?country=EG`).
- Notification to the customer when paid.
- Admin: «طابور الموافقات ← مكافآت تأكيد الصفقة» (held, capped, disputed, paid totals per currency).
- WhatsApp: the approved `montra_deal_check` template text stays as is. When the programme is on, a new template version may add the line below (needs Meta approval before use):
  - AR: «أكّد صفقتك وقيّم التاجر من صفحة الطلب، ويوصلك رصيد في محفظتك.»
  - EN: "Confirm your deal and rate the trader on the request page to get wallet credit."

## Settings

`dealReward.amounts` (JSON per country, e.g. `{"EG": 10}`), `dealReward.monthlyCap`, `dealReward.holdHours`, `dealReward.windowDays`, `dealReward.withdrawable`.
