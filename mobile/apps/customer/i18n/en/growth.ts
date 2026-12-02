/** Growth: public-safe request sharing and "invite a trader" (src/features/growth). */
import type { Messages } from '@montra/core';

export const growth = {
  shareRequest: {
    action: 'Share request',
    message: 'I am looking for an elevator part on the Montra open market (request {ref}). A trader? Send your offer: {url}',
  },
  invite: {
    title: 'Invite a trader',
    hint: 'Know an elevator parts trader? Invite them to Montra to get more offers.',
    action: 'Send the invite',
    message: 'Join Montra and receive elevator part requests from customers for free: {url}',
  },
} satisfies Messages;
