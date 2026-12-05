/** OWNER: agent "customer-market". Account tab and settings (language, country, profile, sign out) + sign-in copy. */
import type { Messages } from '@montra/core';

export const account = {
  screens: {
    language: 'Language',
    country: 'Country',
    profile: 'Profile',
  },
  guest: 'Guest',
  guestHint: 'Sign in to follow your requests and their offers.',
  editProfile: 'Edit profile',
  verifiedBadge: 'Verified',
  sections: {
    mine: 'My account and perks',
    settings: 'Settings',
    help: 'Help and terms',
  },
  menu: {
    verification: 'Account verification',
    providerAccount: 'My provider account',
    providerApply: 'Join as a technician or company',
    providerHintVerified: 'Job requests, my offers, contracts and reviews',
    providerHintApply: 'For technicians and companies: apply to get verified and receive jobs',
    verificationDone: 'Your account is verified',
    verificationHint: 'For technicians and companies: better prices from traders',
    language: 'Language',
    country: 'Default delivery country',
    countryUnset: 'Chosen automatically',
    help: 'Help on WhatsApp',
    about: 'About Montra',
    terms: 'Terms and conditions',
    privacy: 'Privacy policy',
  },
  unread: {
    one: '1 new notification',
    other: '{count} new notifications',
  },
  version: 'Version {version}',
  helpMessage: 'Hello, I need help with the Montra app.',
  openFailed: 'Could not open the link.',
  profile: {
    nameLabel: 'Name',
    nameHint: 'Traders see it when you contact them.',
    nameTooShort: 'Enter at least two characters.',
    phoneLabel: 'Sign-in number (WhatsApp)',
    phoneHint: 'The sign-in number cannot be changed in the app.',
    saved: 'Changes saved',
    failed: 'Could not save the changes.',
  },
  language: {
    hint: 'Choose the language of the app and notifications.',
    restart: 'The app will restart to apply the text direction.',
  },
  country: {
    hint: 'We pre-select it in new requests; you can change it on each request.',
    saved: 'Country saved',
    failed: 'Could not load countries.',
  },
  signIn: {
    title: 'Welcome to Montra',
    subtitle: 'Sign in with your phone number to send requests and follow offers.',
    points: {
      noPassword: 'No password — your phone number is enough',
      whatsapp: 'Your sign-in code arrives on WhatsApp in seconds',
      free: 'Sending requests and comparing offers is free',
    },
    terms: 'By continuing you agree to the',
    termsLink: 'Terms and conditions',
    and: 'and',
    privacyLink: 'Privacy policy',
  },
} satisfies Messages;
