# One account per phone number (2026-12-21)

The phone number is the customer. Whoever first deals with a number opens its account; everything
done from then on belongs to it, and the person finds it all when they sign in with the number's code.

| Who | How | Account for a new number |
|---|---|---|
| Admin | «اشتغل باسم عميل» (`/dashboard/act-as`), buttons on the user, trader and WhatsApp pages | opened with the name and number |
| WhatsApp bot | acts for the number that is writing | opened when the customer asks for something (reading opens nothing) |
| Site assistant | acts for the signed-in user | — (a typed number proves nothing: the visitor signs in with the code) |

Accounts opened for somebody are «shadow» (`User.isShadow`, `claimedAt = null`, no password). The first
sign-in with the code claims the SAME row (`PhoneAuthService.takeOver`), so nothing is moved or merged.

## Admin working as a customer or a trader

`POST /admin/act-as` (ADMIN) sets a separate httpOnly cookie for the storefront (`montra_act_client`) or
the trader portal (`montra_act_trader`). While it exists it wins over the browser's own session there.

- 2 hours, never renewed. Every request re-checks the admin: demoted, disabled or signed out ends it.
- Customers, traders and cabin factories only; never ADMIN or FINANCE accounts.
- A bar «بتشتغل باسم …» with «إنهاء» shows on every page. The device cart is emptied between customers.
- Closed while acting (`common/auth/act-session.ts`): password, sign-in phone and e-mail, two-factor,
  deleting the account, linking WhatsApp or other systems, the business team, wallet withdrawals.
- Every change writes one `activity_logs` row (`act_as.start`, `act_as.write`) with the admin's id, the
  method and the path, never the body.

## WhatsApp

`WhatsAppLinkService.accountForChat`: the account linked by code → the account that signs in with the
chat's number → the linked trader's account. The number comes from WhatsApp, not from the text, and it is
where the sign-in code would go. Never staff or disabled accounts. A chat whose number WhatsApp hides
still links by code.

The chat has the site assistant's account tools. Anything that changes something is prepared, shown to the
customer, and run by `confirm_action` only after they write again (server-checked). Actions prepared on the
site cannot be confirmed from the chat.

What cannot be done in a chat: `send_sign_in_link` sends `/enter#<token>` (`auth/login-link.service.ts`):
32 random bytes, only the SHA-256 stored, 15 minutes, one use, 5 an hour, needs a tap. The link is added
under the reply by the server; the model never sees it.

## Not built

A sales role. Acting as a customer needs an ADMIN account today.
