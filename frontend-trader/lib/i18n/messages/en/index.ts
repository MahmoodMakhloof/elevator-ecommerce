// Barrel: one module per namespace. To add a namespace create ar/<ns>.ts and
// en/<ns>.ts (en typed `typeof Ar`), then import + list it here in BOTH locales.
import { analytics } from "./analytics";
import { auth } from "./auth";
import { balance } from "./balance";
import { business } from "./business";
import { charges } from "./charges";
import { cabin } from "./cabin";
import { common } from "./common";
import { dashboard } from "./dashboard";
import { errors } from "./errors";
import { itemRequests } from "./itemRequests";
import { listings } from "./listings";
import { market } from "./market";
import { nav } from "./nav";
import { notifications } from "./notifications";
import { orders } from "./orders";
import { returns } from "./returns";
import { settings } from "./settings";
import { shell } from "./shell";
import { status } from "./status";
import { support } from "./support";
import { ui } from "./ui";
import { validation } from "./validation";
import type { Messages } from "../../types";

/** Typed as the Arabic shape: a missing or extra namespace is a TS error. */
export const en: Messages = {
  analytics,
  auth,
  balance,
  business,
  charges,
  cabin,
  common,
  dashboard,
  errors,
  itemRequests,
  listings,
  market,
  nav,
  notifications,
  orders,
  returns,
  settings,
  shell,
  status,
  support,
  ui,
  validation,
};
