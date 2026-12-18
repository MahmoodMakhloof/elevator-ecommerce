/** "What do you need?": one entry point that routes to a quote request, "Request a technician" or a tender. */
import type { Messages } from '@montra/core';

export const need = {
  title: 'What do you need?',
  subtitle: 'Answer two short questions and we will take you to the right service.',
  stepOf: 'Question {n} of {total}',
  kindQuestion: 'Do you need parts, or a service or job done?',
  kindParts: 'Spare parts',
  kindPartsHint: 'Ask for a price and receive offers from traders.',
  kindPartsHintManaged: 'Snap the part and Montra brings you the best price.',
  kindWork: 'A service or job',
  kindWorkHint: 'Maintenance, repair, installation or a full project.',
  scopeQuestion: 'Is it a single job or a full project?',
  scopeSingle: 'A single job',
  scopeSingleHint: 'A repair, maintenance or installation by one technician or company.',
  scopeProject: 'A full project',
  scopeProjectHint: 'Several services or companies, with sealed offers (a tender).',
  back: 'Back',
  homeTitle: 'What do you need? Start here',
  homeHint: 'A spare part, a technician or a full project: two questions and we route you.',
} satisfies Messages;
