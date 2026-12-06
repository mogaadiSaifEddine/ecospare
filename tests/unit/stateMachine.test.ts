import { describe, expect, it } from "vitest";
import type { OrderStatus } from "@prisma/client";
import { IllegalTransitionError, TRANSITIONS, availableEvents, transition, type Actor, type OrderEventType } from "@/lib/orders/stateMachine";

const ALL_STATUSES: OrderStatus[] = ["PENDING_PAYMENT", "PAID", "SHIPPED", "DELIVERED", "DISPUTED", "COMPLETED", "REFUNDED", "CANCELLED"];
const ALL_ACTORS: Actor[] = ["BUYER", "SELLER", "SYSTEM", "STAFF"];
const now = new Date("2026-12-06T12:00:00Z");
const future = new Date("2026-12-09T12:00:00Z");
const past = new Date("2026-12-01T12:00:00Z");

describe("order state machine", () => {
  it("walks the happy path", () => {
    let s: OrderStatus = "PENDING_PAYMENT";
    const steps: [OrderEventType, Actor][] = [
      ["PAYMENT_SUCCEEDED", "SYSTEM"],
      ["SHIP", "SELLER"],
      ["DELIVER", "BUYER"],
      ["CONFIRM", "BUYER"],
    ];
    for (const [e, a] of steps) s = transition({ status: s, releaseAt: future }, e, a, now).to;
    expect(s).toBe("COMPLETED");
  });

  it("supports the dispute paths both ways", () => {
    expect(transition({ status: "DELIVERED", releaseAt: future }, "OPEN_DISPUTE", "BUYER", now).to).toBe("DISPUTED");
    expect(transition({ status: "DISPUTED" }, "RESOLVE_REFUND", "STAFF").to).toBe("REFUNDED");
    expect(transition({ status: "DISPUTED" }, "RESOLVE_RELEASE", "STAFF").to).toBe("COMPLETED");
  });

  it("cancels unpaid orders", () => {
    expect(transition({ status: "PENDING_PAYMENT" }, "PAYMENT_FAILED", "SYSTEM").to).toBe("CANCELLED");
    expect(transition({ status: "PENDING_PAYMENT" }, "CANCEL", "BUYER").to).toBe("CANCELLED");
  });

  it("describes side effects", () => {
    expect(transition({ status: "PENDING_PAYMENT" }, "PAYMENT_SUCCEEDED", "SYSTEM")).toMatchObject({ listingStatus: "RESERVED", chargeStatus: "HELD" });
    expect(transition({ status: "SHIPPED" }, "DELIVER", "BUYER")).toMatchObject({ startReleaseWindow: true });
    expect(transition({ status: "DELIVERED", releaseAt: future }, "CONFIRM", "BUYER", now)).toMatchObject({ listingStatus: "SOLD", schedulePayout: true });
    expect(transition({ status: "DISPUTED" }, "RESOLVE_REFUND", "STAFF")).toMatchObject({ refund: true, chargeStatus: "REFUNDED", listingStatus: "ACTIVE_IF_RELIST" });
  });

  it("enforces the 72 h window", () => {
    expect(() => transition({ status: "DELIVERED", releaseAt: past }, "OPEN_DISPUTE", "BUYER", now)).toThrow(IllegalTransitionError);
    expect(() => transition({ status: "DELIVERED", releaseAt: future }, "AUTO_RELEASE", "SYSTEM", now)).toThrow(/WINDOW_OPEN/);
    expect(transition({ status: "DELIVERED", releaseAt: past }, "AUTO_RELEASE", "SYSTEM", now).to).toBe("COMPLETED");
  });

  it("rejects every transition not in the table (full matrix)", () => {
    for (const status of ALL_STATUSES)
      for (const event of Object.keys(TRANSITIONS) as OrderEventType[])
        for (const actor of ALL_ACTORS) {
          const rule = TRANSITIONS[event];
          const legal = rule.from.includes(status) && rule.actors.includes(actor);
          const run = () => transition({ status, releaseAt: event === "AUTO_RELEASE" ? past : future }, event, actor, now);
          if (legal) expect(run).not.toThrow();
          else expect(run, `${event} from ${status} by ${actor}`).toThrow(IllegalTransitionError);
        }
  });

  it("terminal states have no outgoing transitions", () => {
    for (const s of ["COMPLETED", "REFUNDED", "CANCELLED"] as OrderStatus[])
      for (const a of ALL_ACTORS) expect(availableEvents(s, a)).toEqual([]);
  });

  it("only the right actor can act", () => {
    expect(() => transition({ status: "PAID" }, "SHIP", "BUYER")).toThrow(/ACTOR/);
    expect(() => transition({ status: "DELIVERED", releaseAt: future }, "CONFIRM", "SELLER", now)).toThrow(/ACTOR/);
    expect(() => transition({ status: "DISPUTED" }, "RESOLVE_REFUND", "BUYER")).toThrow(/ACTOR/);
    expect(() => transition({ status: "PENDING_PAYMENT" }, "PAYMENT_SUCCEEDED", "BUYER")).toThrow(/ACTOR/);
  });
});
