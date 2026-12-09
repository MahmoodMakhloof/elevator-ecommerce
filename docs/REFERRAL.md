# «هات زميلك» — invite a colleague (growth item 4)

Every signed-in user (customer, technician, trader) has a personal invite code and a ready WhatsApp
link. The friend opens `https://<site>/invite/<CODE>`:

- **App installed** (customer app, from the APK build that claims `/invite/`): the app opens, `captureAppAttribution`
  keeps the code, and it is sent with the OTP sign-up.
- **Not installed**: the website's `/invite/<CODE>` page stores the code in the first-touch attribution
  (`lib/attribution/capture.ts`). A friend's code is kept until sign-up even when an ad or search visit
  came first. It is sent with the OTP sign-up.

## Flow (backend/src/referral)

1. **Sign-up** (`POST /auth/otp/verify`, new account with `attribution.refCode`): `bindOnSignup` creates a
   `Referral` row (PENDING), unless the programme is off, the code is unknown, the inviter is inactive,
   or the phone was already invited once (`phoneKey` = SHA-256 of the digits, unique for ever).
2. **Review flags**: same phone as the inviter → `FLAGGED/SELF_REFERRAL`; another invited account from the
   same install id (web/app random id, sent only with a ref code; falls back to IP + browser) →
   `FLAGGED/SAME_DEVICE`, and earlier look-alikes still waiting are flagged too (`referral.flagSameDevice`).
3. **First completed order** — a sweep every 5 minutes (CronLock) marks `qualifiedAt` when, after the invite,
   the friend (setting `referral.qualifyOn`):
   - `DEAL`: chose an offer on a part request (revealed a trader's contact), or, for an invited trader, a
     customer chose their offer;
   - `DELIVERED`: a store order of theirs was delivered;
   - `EITHER` (default): whichever first.
   Only within `referral.qualifyWithinDays` (90) of sign-up. A request alone never qualifies.
4. **Payout** (`pay`): the inviter's country amount from `referral.rewardAmounts` (JSON per country, in that
   country's currency) is credited to their wallet as `WalletEntryReason.REFERRAL_REWARD`, idempotency key
   `referral:<id>:reward`, in the same transaction as the row's REWARDED status (`walletTxId` unique).
   Stops instead of paying: no amount for the country (NO_REWARD), monthly cap reached (CAPPED,
   `referral.monthlyCap`), wallet in another currency or no known currency (HELD — never converted or guessed).
   FLAGGED rows wait for an admin.
5. **Withdrawals**: with `referral.withdrawable` off (default) the reward is credit to spend on Montra:
   `wallet-withdrawal.service.ts` keeps the total ever credited as invite reward out of a cash withdrawal.

## Surfaces

| Surface | Where |
| --- | --- |
| Website | `/rewards` (share card `components/referral/InviteCard.tsx`), landing `/invite/[code]` |
| Customer app | Account → «هات زميلك» (`app/invite.tsx`) |
| Business app | Account → «هات زميلك» (`app/account/invite.tsx`) — traders invite colleagues |
| Shared app card | `mobile/packages/core/src/ui/InviteCard.tsx`, API `referralApi.me` |
| Admin | «هات زميلك» `/dashboard/referrals`: totals, rewards per currency, top inviters, review queue (approve/reject) |

## Settings (الإعدادات ← الأسواق)

`referral.enabled`, `referral.rewardAmounts` (e.g. `{"EG": 50, "SA": 15}`; empty = codes work, no reward),
`referral.monthlyCap`, `referral.withdrawable`, `referral.flagSameDevice`, `referral.qualifyOn`,
`referral.qualifyWithinDays`.

## Notes

- Invites by traders who join through the trader portal sign-up are not bound yet (that form sends no
  attribution); invited traders who sign up in the apps or on the website are.
- The `/invite/` app link needs a new APK build (intent filters are native); until then the website page handles it.
