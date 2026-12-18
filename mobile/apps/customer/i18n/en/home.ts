/** OWNER: agent "customer-market". Home tab (camera-first "Request a part"). */
import type { Messages } from '@montra/core';

export const home = {
  title: 'Montra',
  requestPart: 'Request a part',
  heroTitle: 'Ask for any elevator part',
  heroSubtitle: 'Snap the part and traders in your country send you their prices within minutes.',
  camera: 'Snap and request a part',
  cameraHint: 'Photograph the part or its nameplate',
  gallery: 'Choose from photos',
  voice: 'Record a voice note',
  write: 'Or type your request',
  continueDraft: 'Finish your unsent request',
  continueDraftHint: 'We kept what you entered last time.',
  stepsTitle: 'How Montra works',
  steps: {
    one: { title: 'Snap or record', body: 'A photo of the part or its nameplate, or a voice note.' },
    two: { title: 'Prices arrive', body: 'We send your request to traders in your country right away and they reply with offers.' },
    three: { title: 'Compare and contact', body: 'Offers are sorted cheapest first. Contact the trader directly on WhatsApp.' },
  },
  latestTitle: 'Your open requests',
  latestFailed: 'Could not load your requests.',
  verifyTitle: 'Technician or company?',
  verifyBody: 'Get verified so traders see a “verified” badge and give you professional prices.',
  verifyBodyManaged: 'Get verified to receive professional prices from Montra.',
  verifyAction: 'Get verified',
} satisfies Messages;
