# Owner alerts on Telegram

Every admin notice (receipts and invoices to confirm, disputes, delivery failures, reports, used-market
flags…) and the main business events reach the owner on Telegram, checked once a minute:
new sign-ups, part quote requests, store orders, technician/company requests, published tenders
(cabin requests for quotes included), cabin orders, support tickets, partner applications and
verification requests. Code: `backend/src/owner-alerts/`. Nothing in the features changes: the job
reads new rows by their creation time and never sends one twice.

## Setup (GitHub only — never put the token in the repo or in chat)

1. In Telegram open **@BotFather** → `/newbot` → name «Montra Alerts», a username ending in `bot` →
   copy the token.
2. Open your new bot and press **Start** (a bot can only write to someone who started it).
3. Get your chat id: open **@userinfobot** → Start → it replies with your `Id` (a number).
   For a group: add the bot to the group, send a message, and use the group id (starts with `-100`).
4. GitHub → Settings → Secrets and variables → Actions:
   - Secret `TELEGRAM_BOT_TOKEN`
   - Variable `TELEGRAM_OWNER_CHAT_ID` (several people: comma-separated ids)
5. Deploy. Within a minute the bot says «مونترا متصلة بتليجرام»; from then on every new event is sent.
   Admin → «الربط» → «جرّب إشعار تليجرام» sends a test message any time.
