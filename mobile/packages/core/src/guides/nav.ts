/**
 * Where the guide's links go. Both apps show the same screens (GuidesHub, GuideArticle); the customer app also
 * asks for a part or a technician from them, and a trader's app, which has neither, leaves those out.
 */
import { createContext, useContext } from 'react';
import type { FaultRef } from '../faults/FaultLibrary';

export interface GuideNav {
  openGuide: (slug: string) => void;
  openHub: () => void;
  openFaults: () => void;
  openCode: (ref: FaultRef) => void;
  /** A quote request for a part named in a guide. */
  requestPart?: (term: string, guide: string) => void;
  /** The store search. */
  searchPart?: (term: string) => void;
  hireTechnician?: (title?: string) => void;
}

const none = () => undefined;
export const GuideNavContext = createContext<GuideNav>({ openGuide: none, openHub: none, openFaults: none, openCode: none });
export const useGuideNav = (): GuideNav => useContext(GuideNavContext);
