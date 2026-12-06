/** OWNER: foundation (root/tab layouts, mode gate). */
import type { Messages } from '@montra/core';

export const nav = {
  tabs: {
    inbox: 'Inbox',
    products: 'Products & prices',
    finance: 'Money',
    team: 'Team',
    account: 'My account',
  },
  notFound: {
    title: 'Page not found',
    message: 'The link may have changed or the page was removed.',
    goHome: 'Back to home',
  },
  unsupported: {
    title: 'This app is for traders and factories',
    message: 'Yours is a customer account. To request parts and follow offers, use the Montra app. If you are a technician or an installation/maintenance company, your provider account is in the Montra app (Account > My provider account), where you apply for verification.',
    openCustomerApp: 'Open the Montra app',
    providerTitle: 'Your provider account moved to the Montra app',
    providerMessage: 'Technician job requests, your offers, maintenance contracts and reviews now live in the Montra app, under Account > My provider account. Sign in there with the same account.',
    openProviderArea: 'Open my provider account',
    useAnotherAccount: 'Use another account',
  },
  signIn: {
    title: 'Montra Business',
    subtitle: 'For traders and cabin factories. Sign in with the phone number on your account.',
    emailAccountHint: 'Is your account registered with email only? Contact Montra support to add your phone number, then sign in with it here.',
  },
  loadProfileFailed: 'Could not load your account.',
  roleBlocked: {
    title: 'This screen is not available for your role',
    message: 'The account owner or another team in the business handles it. Your work is in the tabs shown.',
    home: 'Back to the inbox',
  },
  chooseBusiness: {
    title: 'Choose the business',
    hint: 'You are on the team of more than one business. Choose the one you are working for now; to change it later, sign out and sign in again.',
    roleLine: 'Your role: {role}',
  },
} satisfies Messages;
