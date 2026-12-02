/** OWNER: foundation (root/tab layouts, mode gate). */
import type { Messages } from '@montra/core';

export const nav = {
  tabs: {
    market: 'Part requests',
    orders: 'Orders',
    products: 'My products',
    finance: 'Finance',
    more: 'More',
    cabinOrders: 'Cabin orders',
    catalog: 'Cabin catalog',
  },
  notFound: {
    title: 'Page not found',
    message: 'The link may have changed or the page was removed.',
    goHome: 'Back to home',
  },
  unsupported: {
    title: 'This app is for traders, factories and verified technicians',
    message: 'Yours is a customer account. To request parts and follow offers, use the Montra app. If you are a technician or an installation/maintenance company, verify your account in the Montra app; once approved, sign in here to use Services mode.',
    openCustomerApp: 'Open the Montra app',
    useAnotherAccount: 'Use another account',
  },
  signIn: {
    title: 'Montra Business',
    subtitle: 'For traders and cabin factories. Sign in with the phone number on your account.',
    emailAccountHint: 'Is your account registered with email only? Contact Montra support to add your phone number, then sign in with it here.',
  },
  loadProfileFailed: 'Could not load your account.',
} satisfies Messages;
