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

## Pilot recommendation

The code default for `dealReward.amounts` stays `{}` (programme off). The pilot value is set by the owner in the admin settings, not in code. Recommended shape for the pilot: **small and capped**.

- **Small:** a token amount per confirmed deal, well below the margin Montra would earn from the same request. The reward pays for an answer and a rating, not for the purchase.
- **Capped:** keep `dealReward.monthlyCap` low (the default is 5 per customer per month) and leave `dealReward.withdrawable` at 0 so the credit stays inside the wallet.
- Start with one country (Egypt) and review the held, capped and disputed totals in the admin approvals queue before raising either number.

The example in the setting's help text (`{"EG": 10}`) only shows the JSON format; it is not a recommended amount.

## Small and capped (Stage 2, audit B-4)

Recommended for the pilot (owner decision 5): **small and capped**, e.g. `{"EG": 5}` with the default `monthlyCap` 5.
Saving validates it: each country amount is a number from 0 to 100 (`DEAL_REWARD_MAX_PER_DEAL`), and `monthlyCap` is at
most 20, so the worst case per customer per month is bounded. The credit is internal and not withdrawable unless
`dealReward.withdrawable` is switched on. The quality of the signal (self-reported vs corroborated vs inferred) is on
«مؤشرات النمو» (docs/MONEY.md §5).
