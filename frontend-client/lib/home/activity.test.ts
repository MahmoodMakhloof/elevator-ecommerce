import { describe, expect, it } from "vitest";
import { contractState, jobState, latest, newestFirst, orderState, tenderState } from "./activity";

describe("«طلباتي»: where an entry stands", () => {
  it("a technician's or a company's offers wait for the customer", () => {
    expect(jobState({ status: "OPEN", offersCount: 2 })).toEqual({ group: "reply", waits: "offers", offers: 2 });
    expect(jobState({ status: "OPEN", offersCount: 0 }).group).toBe("running");
    expect(jobState({ status: "CLOSED", offersCount: 2 }).group).toBe("done");
  });

  it("a transfer still owed waits, unless the order ended", () => {
    expect(orderState({ status: "PENDING", depositStatus: "PENDING" })).toEqual({ group: "reply", waits: "transfer", offers: 0 });
    expect(orderState({ status: "SHIPPED", depositStatus: "CONFIRMED" }).group).toBe("running");
    expect(orderState({ status: "CANCELLED", depositStatus: "PENDING" }).group).toBe("done");
    expect(orderState({ status: "DELIVERED" }).group).toBe("done");
  });

  it("bids are compared once the tender closed; a draft waits to be finished", () => {
    expect(tenderState({ status: "OPEN", bidsCount: 3 }).group).toBe("running");
    expect(tenderState({ status: "CLOSED", bidsCount: 3 })).toEqual({ group: "reply", waits: "offers", offers: 3 });
    expect(tenderState({ status: "CLOSED", bidsCount: 0 }).group).toBe("running");
    expect(tenderState({ status: "DRAFT", bidsCount: 0 }).waits).toBe("draft");
    expect(tenderState({ status: "AWARDED", bidsCount: 3 }).group).toBe("done");
  });

  it("a proposed contract waits for whoever may accept it", () => {
    const contract = (status: "PROPOSED" | "ACTIVE" | "COMPLETED", accept = false, logged = 0) => contractState({ status, can: { accept }, summary: { logged } });
    expect(contract("PROPOSED", true)).toMatchObject({ group: "reply", waits: "contract" });
    expect(contract("PROPOSED").group).toBe("running");
    expect(contract("ACTIVE").group).toBe("running");
    expect(contract("ACTIVE", false, 2)).toMatchObject({ group: "reply", waits: "visit", offers: 0 });
    expect(contract("COMPLETED", false, 1).group).toBe("done");
  });

  it("the merged list is newest first, by the latest change", () => {
    expect(latest("2026-12-20", null, "2026-12-22", undefined)).toBe("2026-12-22");
    expect([{ at: "2026-12-20" }, { at: "2026-12-22" }].sort(newestFirst)[0].at).toBe("2026-12-22");
  });
});
