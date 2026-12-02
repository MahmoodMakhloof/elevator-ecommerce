/** OWNER: foundation (root/tab layouts). Tab labels and app-level screens. */
import type { Messages } from '@montra/core';

export const nav = {
  tabs: {
    home: 'Home',
    requests: 'My requests',
    store: 'Store',
    projects: 'My projects',
    account: 'Account',
  },
  notFound: {
    title: 'Page not found',
    message: 'The link may have changed or the page was removed.',
    goHome: 'Back to home',
  },
  signInPrompt: {
    title: 'Sign in to follow your requests',
    message: 'Just your phone number — the code arrives on WhatsApp.',
  },
} satisfies Messages;
