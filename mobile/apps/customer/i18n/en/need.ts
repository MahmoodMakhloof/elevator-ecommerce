/** "What do you need?" (centre tab): one screen, each choice opens its own form. */
import type { Messages } from '@montra/core';

export const need = {
  title: 'What do you need?',
  groups: { parts: 'Spare parts', work: 'Technician or company', project: 'A project or a cabin' },
  parts: 'Ask for a part price',
  partsHint: 'Snap it or type it and get prices',
  partsHintManaged: 'Snap it or type it and get the best price',
  repair: 'Repair a fault',
  repairHint: 'The elevator stopped or has a problem',
  maintenance: 'Maintenance',
  maintenanceHint: 'A check and service visit',
  installation: 'Install an elevator',
  installationHint: 'A new elevator for a house or building',
  modernization: 'Modernise an old elevator',
  modernizationHint: 'New controller, machine or doors',
  project: 'Publish a tender',
  projectHint: 'Sealed bids from several companies',
  cabin: 'Design a new cabin',
  cabinHint: 'Pick the materials; a verified factory makes it',
  unsure: 'Not sure? Ask the assistant',
} satisfies Messages;
