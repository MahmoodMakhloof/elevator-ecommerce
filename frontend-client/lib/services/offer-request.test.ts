import { describe, expect, it } from "vitest";
import {
  OFFER_REQUEST_PATH,
  legacyBookingRedirect,
  offerRequestHref,
  parseOfferPrefill,
  prefillDetails,
  prefillTitle,
} from "./offer-request";

const q = (href: string) => new URLSearchParams(href.split("?")[1] ?? "");
const ar = (a: string) => a;
const en = (_a: string, e: string) => e;

describe("offerRequestHref", () => {
  it("is the bare request page with nothing to pre-fill", () => {
    expect(offerRequestHref()).toBe(OFFER_REQUEST_PATH);
  });

  it("carries the service slug and the elevator facts", () => {
    const href = offerRequestHref("installation", { floors: 6, buildingType: "RESIDENTIAL", capacityKg: 630, doorType: "AUTOMATIC" });
    expect(href.startsWith(`${OFFER_REQUEST_PATH}?`)).toBe(true);
    expect(Object.fromEntries(q(href))).toEqual({
      service: "installation",
      floors: "6",
      buildingType: "RESIDENTIAL",
      capacityKg: "630",
      doorType: "AUTOMATIC",
    });
  });

  it("drops out-of-range values and marks urgent requests", () => {
    const href = offerRequestHref("repair", { urgent: true, floors: 999, capacityKg: 5, elevatorType: "ROCKET" });
    expect(Object.fromEntries(q(href))).toEqual({ service: "repair", urgent: "1" });
  });
});

describe("parseOfferPrefill", () => {
  it("round-trips offerRequestHref", () => {
    const p = parseOfferPrefill(q(offerRequestHref("maintenance", { floors: 8, buildingType: "MEDICAL" })));
    expect(p).toEqual({ service: "maintenance", floors: 8, buildingType: "MEDICAL", elevatorType: "HOSPITAL" });
  });

  it("ignores unknown services and junk numbers", () => {
    expect(parseOfferPrefill(new URLSearchParams("service=rocket&floors=abc&capacityKg=1"))).toEqual({});
  });
});

describe("legacyBookingRedirect (/services/book)", () => {
  it("maps every old booking type to its category slug", () => {
    expect(legacyBookingRedirect(new URLSearchParams("type=NEW_INSTALLATION"))).toBe(`${OFFER_REQUEST_PATH}?service=installation`);
    expect(legacyBookingRedirect(new URLSearchParams("type=MAINTENANCE_CONTRACT"))).toBe(`${OFFER_REQUEST_PATH}?service=maintenance`);
    expect(legacyBookingRedirect(new URLSearchParams("type=REPAIR"))).toBe(`${OFFER_REQUEST_PATH}?service=repair`);
    expect(legacyBookingRedirect(new URLSearchParams("type=MODERNIZATION"))).toBe(`${OFFER_REQUEST_PATH}?service=modernization`);
  });

  it("keeps what the old calculator link carried, Arabic door words included", () => {
    const href = legacyBookingRedirect(
      new URLSearchParams({ type: "NEW_INSTALLATION", buildingType: "RESIDENTIAL", floors: "2", stops: "3", capacityKg: "630", doorType: "أوتوماتيك" }),
    );
    expect(Object.fromEntries(q(href))).toEqual({
      service: "installation",
      floors: "2",
      kind: "PASSENGER",
      buildingType: "RESIDENTIAL",
      capacityKg: "630",
      doorType: "AUTOMATIC",
    });
  });

  it("without a query goes to the plain request", () => {
    expect(legacyBookingRedirect(new URLSearchParams(""))).toBe(OFFER_REQUEST_PATH);
  });
});

describe("prefill text", () => {
  it("titles the job, but leaves a repair for the customer to describe", () => {
    expect(prefillTitle({ service: "installation" }, ar, true)).toBe("تركيب مصعد جديد");
    expect(prefillTitle({ service: "maintenance" }, en, true)).toBe("A periodic maintenance contract for an elevator");
    expect(prefillTitle({ service: "repair" }, ar, true)).toBe("");
    expect(prefillTitle({ service: "repair" }, ar, false)).toBe("إصلاح عطل في المصعد");
    expect(prefillTitle({ service: "installation", title: "مصعد فيلا" }, ar, true)).toBe("مصعد فيلا");
    expect(prefillTitle({}, ar, false)).toBe("");
  });

  it("writes the calculator facts as one line", () => {
    expect(prefillDetails({ buildingType: "RESIDENTIAL", capacityKg: 630, doorType: "AUTOMATIC" }, ar)).toBe(
      "مبنى سكني · الحمولة 630 كجم · باب أوتوماتيك",
    );
    expect(prefillDetails({ buildingType: "VILLA", machineType: "GEARLESS", tier: "PREMIUM" }, ar)).toBe("فيلا · ماكينة جيرلس · الفئة الفاخرة (مكونات إيطالية وأوروبية)");
    expect(parseOfferPrefill(new URLSearchParams({ machineType: "GEARED", tier: "GOLD" }))).toEqual({ machineType: "GEARED" });
    expect(prefillDetails({}, en)).toBe("");
  });
});
