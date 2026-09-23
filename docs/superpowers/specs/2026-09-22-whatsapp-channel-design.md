# WhatsApp channel: AI customer support + trader notifications

Date: 2026-09-22 · Status: approved by owner (delegated: "pick the best free, safest option, build it, ship it")

## Decision

Montra is not Meta-verified and wants a free solution, so the channel runs on
**self-hosted WAHA (`devlikeapro/waha:gows-2026.8.2`, GOWS engine)**. It links to a
WhatsApp number when an admin scans a QR code in the Montra admin panel.

Every call goes through a `WhatsAppProvider` abstraction. A Meta Cloud API adapter can
replace WAHA later without touching the inbox, bot or notifier. That later adapter is
out of scope here.

Unofficial clients risk a permanent number ban, so **ban avoidance is a first-class
requirement**. Montra never sends a first message to a stranger. Every message goes
through one rate-limited, human-paced outbox.

## Ban-avoidance rules (enforced in code, not by convention)

1. **Never cold-message.** A proactive (business-initiated) message is only sent to a chat that has
   messaged us before AND has opted in (trader link flow). Customers are only ever *replied to*.
2. **One sender, human pacing.** All outbound traffic goes through the `whatsapp_messages` outbox, sent by one
   worker, one message at a time:
   - For replies, `sendSeen` → `startTyping` → wait `clamp(len*40ms, 1.5s, 8s) + jitter(0–1.5s)` → `sendText` → `stopTyping`.
   - Global gap between any two sends is ≥ 4s + jitter(0–3s).
3. **Caps:**
   - At most `maxPerMinute` sends globally (default 8).
   - At most `dailyProactiveCap` proactive notification messages per day (default 150).
   - At most 20 AI replies per chat per hour. Over the limit, the bot replies once with "we'll get back to you" and hands off to a human.
4. **Coalescing.** Trader notifications queued for the same chat within a 3-minute window merge into ONE message.
5. **Quiet hours.** Proactive notifications are not sent between 23:00 and 08:00 Africa/Cairo. They are deferred to 08:00 plus random 0–20 min. Replies are always sent.
6. **Opt-out.** A trader can send `إيقاف` or `stop` at any time. After that, no more notifications go out until they re-link or re-enable.
7. **No groups, status, channels or broadcasts.** Those inbound events are ignored and nothing is ever sent to them.
8. **Links only in replies.** Proactive notifications carry at most one link, and it points to Montra's own domain.
9. **Kill switches.** Admin can pause the bot and pause notifications instantly (`WhatsAppConfig`). If the session is not `WORKING`, the worker does not send; messages stay `QUEUED`. Proactive messages older than 24h expire to `SKIPPED`.

## Architecture (backend `src/whatsapp/`)

| Unit | Responsibility |
|---|---|
| `providers/whatsapp.provider.ts` | abstract class: `getSession()`, `ensureSession()`, `getQr()`, `logout()`, `restart()`, `sendText(chatId,text)`, `sendSeen(chatId)`, `startTyping(chatId)`, `stopTyping(chatId)`, `resolvePhone(chatId)` |
| `providers/waha.provider.ts` | WAHA HTTP implementation. `fetch` with `X-Api-Key`, 15s timeout. `ensureSession` creates or updates session `default` with the webhook (url, hmac key, events `message` + `session.status`), `ignore` groups/status/channels/broadcast = true, and deviceName `Montra`. |
| `whatsapp-webhook.controller.ts` | `POST /whatsapp/webhook`. `@Public`. Verifies `X-Webhook-Hmac` (sha512 of the raw body with `WHATSAPP_WEBHOOK_SECRET`) with a timing-safe compare. Rejects with 401 on mismatch. Always returns 200 fast and processes asynchronously. |
| `whatsapp-inbound.service.ts` | Drops `fromMe`, non-`@c.us`/`@lid` chats and duplicates (`waMessageId` unique). Upserts the conversation and stores the IN message. Order of handling: (1) link/opt-out commands, (2) HUMAN mode → notify admin and stop, (3) handoff keywords (`موظف`, `خدمة العملاء`, `agent`, `human`) → switch to HUMAN and send an ack, (4) bot enabled → AI reply. |
| `whatsapp-bot.service.ts` | Builds history from the last 12 messages of the conversation. Calls `ChatService.sendMessage({ channel: 'whatsapp', messages })`. Formats the reply for WhatsApp via `format.ts` and enqueues it as kind `AI`. |
| `format.ts` (pure) | HTML → WhatsApp text (`<b>`→`*x*`, `<li>`→`• `, strips other tags, decodes entities). Appends up to 4 parts as `• name — price ج.م\n  link`, where link = `${FRONTEND_CLIENT_URL}/items/${slug ?? itemId}`. Hard-caps the message at 3500 chars. |
| `whatsapp-outbox.service.ts` | `enqueue({conversationId, kind, body, proactive, notificationId?})`. The worker runs an `@Interval(3000)` tick under `CronLockService`. It sends at most one message per tick, applies all the pacing, caps, quiet-hours and coalescing rules above, retries up to 3 times with backoff, then marks the message `FAILED`. |
| `whatsapp-notifier.service.ts` | `onNotification(n)`, called by `NotificationsService.create()` after insert and never allowed to throw. When `n.traderId` is set, the trader has opted in with a linked chat, and notifications are enabled, it enqueues a proactive `NOTIFICATION`: `🔔 *{title}*\n{message}\n{link → absolute trader-portal URL}`. |
| `whatsapp-link.service.ts` | Trader link codes: 6-digit code, 15-min TTL, stored on `TraderProfile`. Inbound text containing `MONTRA-<code>` links that chat: sets `whatsappChatId`, `whatsappPhone`, `whatsappNotify=true` and `whatsappLinkedAt`, and sends a confirmation reply. `إيقاف`/`stop` from a linked chat sets `whatsappNotify=false`. |
| `whatsapp-admin.controller.ts` | Admin-only endpoints (see API). |
| `whatsapp-trader.controller.ts` | Trader-only endpoints (see API). |

Module is dormant unless `WHATSAPP_ENABLED=true`:
- The webhook returns 404.
- The worker does not tick.
- Admin status reports `{enabled:false}`.
- The notifier does nothing.

Env:
- `WHATSAPP_ENABLED`
- `WAHA_URL` (default `http://waha:3000`)
- `WAHA_API_KEY`
- `WHATSAPP_WEBHOOK_SECRET`
- `WHATSAPP_WEBHOOK_URL` (default `http://backend:4422/api/v1/whatsapp/webhook`)
- `FRONTEND_CLIENT_URL` (default `https://montralift.com`)
- `FRONTEND_TRADER_URL` (default `https://trader.montralift.com`)

`ChatService.sendMessage` gains an optional `channel: 'web' | 'whatsapp'` (default `'web'`, so current web behaviour is unchanged). For `whatsapp` it:
- drops the `add_to_cart` tool;
- appends a prompt addendum: WhatsApp formatting, give product links not cart actions, short messages, and "say you'll connect them to a human if they ask about a specific order";
- does not persist through `ChatPersistenceService`, because the WhatsApp tables are the record.

`ChatPart` must carry `slug` (add it if missing) so links use the Arabic SEO slugs.

## Data model (one migration `20260922100000_whatsapp_channel`)

```prisma
enum WhatsAppConversationMode { BOT HUMAN }
enum WhatsAppDirection { IN OUT }
enum WhatsAppMessageKind { CUSTOMER AI AGENT NOTIFICATION SYSTEM }
enum WhatsAppMessageStatus { RECEIVED QUEUED SENT FAILED SKIPPED }

model WhatsAppConversation {
  id            String   @id @default(uuid())
  chatId        String   @unique           // 2012xxxxxxx@c.us or xxx@lid
  phone         String?                    // E.164 digits, resolved via provider when @lid
  displayName   String?                    // pushName
  traderId      String?                    // set when the chat is a linked trader
  mode          WhatsAppConversationMode @default(BOT)
  humanUntil    DateTime?                  // HUMAN mode auto-reverts to BOT after this
  unread        Int      @default(0)
  lastInboundAt DateTime?
  lastMessageAt DateTime?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  messages      WhatsAppMessage[]
  trader        TraderProfile? @relation(fields: [traderId], references: [id], onDelete: SetNull)
  @@index([lastMessageAt])
  @@map("whatsapp_conversations")
}

model WhatsAppMessage {
  id             String   @id @default(uuid())
  conversationId String
  direction      WhatsAppDirection
  kind           WhatsAppMessageKind
  body           String   @db.Text
  status         WhatsAppMessageStatus
  proactive      Boolean  @default(false)
  waMessageId    String?  @unique
  notificationId String?
  sentByUserId   String?                   // admin who typed an AGENT reply
  attempts       Int      @default(0)
  error          String?  @db.Text
  sendAfter      DateTime @default(now())
  sentAt         DateTime?
  createdAt      DateTime @default(now())
  conversation   WhatsAppConversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  @@index([status, sendAfter])
  @@index([conversationId, createdAt])
  @@map("whatsapp_messages")
}

model WhatsAppConfig {           // single row id = "default"
  id                   String  @id @default("default")
  botEnabled           Boolean @default(true)
  notificationsEnabled Boolean @default(true)
  dailyProactiveCap    Int     @default(150)
  maxPerMinute         Int     @default(8)
  handoffHours         Int     @default(12)
  updatedAt            DateTime @updatedAt
  @@map("whatsapp_config")
}

// TraderProfile additions
whatsappChatId          String?   @unique
whatsappPhone           String?
whatsappNotify          Boolean   @default(false)
whatsappLinkedAt        DateTime?
whatsappLinkCode        String?   @unique
whatsappLinkCodeExpires DateTime?
```

## API contract (prefix `/api/v1`)

Admin (`ADMIN` role, same guard pattern as other admin controllers):
- `GET  /admin/whatsapp/status` →
  `{ enabled, session: { status: 'STOPPED'|'STARTING'|'SCAN_QR_CODE'|'WORKING'|'FAILED'|'UNKNOWN', me: { id, phone, pushName } | null }, config: WhatsAppConfig, stats: { sentToday, proactiveToday, queued, failed24h } }`
- `POST /admin/whatsapp/connect` → ensures and starts the session and returns the status.
- `GET  /admin/whatsapp/qr` → `{ mimetype, data }` (base64 PNG). 409 if the status is not `SCAN_QR_CODE`.
- `POST /admin/whatsapp/logout` → status.
- `PATCH /admin/whatsapp/config` body is a partial of `{ botEnabled, notificationsEnabled, dailyProactiveCap (10–1000), maxPerMinute (1–20), handoffHours (1–72) }` → config.
- `GET  /admin/whatsapp/conversations?search=&mode=&page=1&limit=30` → `{ items: [{ id, chatId, phone, displayName, trader: {id, companyName}|null, mode, unread, lastMessageAt, lastMessage: {body, direction, kind, createdAt}|null }], total, page, limit }`
- `GET  /admin/whatsapp/conversations/:id/messages?before=<iso>&limit=50` → `{ conversation, messages: [{ id, direction, kind, body, status, createdAt, sentAt, error }] }`, newest last. Opening the thread resets `unread` to 0.
- `POST /admin/whatsapp/conversations/:id/reply` body `{ text }` (1–3000 chars) → switches the conversation to HUMAN (humanUntil = now + handoffHours), enqueues an AGENT message and returns it.
- `PATCH /admin/whatsapp/conversations/:id/mode` body `{ mode: 'BOT'|'HUMAN' }` → conversation.

Trader (a portal user as judged by `canUsePortal()`, scoped to their own TraderProfile):
- `GET  /trader/whatsapp` → `{ available: boolean, montraNumber: string|null, linked: boolean, phone: string|null, notify: boolean, linkedAt }`. `available` = enabled && session WORKING.
- `POST /trader/whatsapp/link-code` → `{ code: 'MONTRA-482913', expiresAt, waLink: 'https://wa.me/<montraNumber>?text=<urlencoded "تفعيل إشعارات مونترا MONTRA-482913">' }`
- `PATCH /trader/whatsapp` body `{ notify: boolean }` → same shape as GET. Enabling requires linked.
- `DELETE /trader/whatsapp` → unlinks (clears the chat fields and sets notify=false).

## Frontends

- **frontend-admin**: a new page "واتساب" in the dashboard nav.
  - Connection card:
    - status badge;
    - "ربط الرقم" button → shows the QR, polling `/qr` + `/status` every 3s until WORKING;
    - linked number;
    - logout.
  - Kill-switch toggles and caps.
  - Today's stats.
  - Two-pane inbox:
    - conversation list with search and a mode filter; trader chats get a badge;
    - thread view with bubbles colour-coded by kind (customer / AI / agent / notification);
    - reply box;
    - "إرجاع للبوت" / "استلام المحادثة" toggle.
  - Poll every 5s.
  - Egyptian Arabic, RTL, existing Montra design tokens and components.
- **frontend-trader**: a "إشعارات واتساب" card on the existing settings/notifications screen.
  - Unavailable → explanatory text.
  - Not linked → "ربط واتساب" button → gets a code → shows the code, an "افتح واتساب" button (waLink) and instructions. Polls GET every 4s until linked.
  - Linked → shows the phone, a notify toggle and an unlink option.
  - Add ar + en i18n keys following the portal's translations file.

## Infra

- `docker-compose.yml`: a `waha` service under compose **profile `whatsapp`**:
  - image `devlikeapro/waha:gows-2026.8.2`;
  - `mem_limit: 512m`;
  - volume `waha_sessions:/app/.sessions`;
  - on the internal network only, with no host ports;
  - env: `WHATSAPP_DEFAULT_ENGINE=GOWS`, `WAHA_API_KEY`, `WAHA_DASHBOARD_ENABLED=False`, `WHATSAPP_SWAGGER_ENABLED=False`, `WAHA_PRINT_QR=False`, `WAHA_LOG_FORMAT=JSON`, `WHATSAPP_RESTART_ALL_SESSIONS=True`, `WAHA_CLIENT_DEVICE_NAME=Montra`;
  - json-file log limits like the other services.

  Because of the profile, CI deploys never pull the ~850MB image. It is pulled once on the VPS, and `COMPOSE_PROFILES=whatsapp` is then set in the VPS `.env`.
- Backend env passthrough for the variables above. `WHATSAPP_ENABLED` defaults to `false`.
- Staging leaves WhatsApp disabled.

## Testing

- Unit tests:
  - `format.ts`;
  - HMAC verification;
  - pacing, caps, quiet hours and coalescing (pure scheduling functions with an injected clock);
  - inbound routing (commands, handoff, dedupe, ignore rules) with a fake provider;
  - link-code lifecycle;
  - notifier gating.
- `ChatService` channel tests: the whatsapp channel has no `add_to_cart`, and the web channel is unchanged.
- The existing unit suites stay green. `tsc` runs clean on the backend and on both touched frontends.

## Out of scope

- Meta Cloud API adapter.
- Media and voice messages. The bot replies once asking for text and offers a human.
- Customer order lookup by phone. Phones are unverified, so this would leak order data.
- Multiple numbers.
