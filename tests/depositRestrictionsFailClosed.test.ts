import { describe, expect, it } from "vitest";
import { checkPersonalDepositLimit, isUserRestrictedFromDeposits } from "../src/db";
import type { D1Database } from "../src/types";

function createFailingD1(): D1Database {
  return {
    prepare() {
      return {
        bind() {
          return {
            async first() {
              throw new Error("D1_UNAVAILABLE");
            },
            async all() {
              throw new Error("D1_UNAVAILABLE");
            },
            async run() {
              throw new Error("D1_UNAVAILABLE");
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

function createRowD1(row: Record<string, unknown> | null): D1Database {
  return {
    prepare() {
      return {
        bind() {
          return {
            async first() {
              return row;
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

describe("deposit safety restriction checks fail closed", () => {
  it("blocks deposits with lookup_unavailable when D1 throws in isUserRestrictedFromDeposits", async () => {
    const res = await isUserRestrictedFromDeposits(createFailingD1(), 1001);
    expect(res).toEqual({ restricted: true, reason: "lookup_unavailable", until: null });
  });

  it("blocks deposits with unavailable=true when D1 throws in checkPersonalDepositLimit", async () => {
    const res = await checkPersonalDepositLimit(createFailingD1(), 1001, 500);
    expect(res).toEqual({ exceeded: true, limitLkr: null, unavailable: true });
  });

  it("allows deposits when no safety preferences row exists", async () => {
    const db = createRowD1(null);
    expect(await isUserRestrictedFromDeposits(db, 1002)).toEqual({ restricted: false });
    expect(await checkPersonalDepositLimit(db, 1002, 5000)).toEqual({ exceeded: false, limitLkr: null });
  });

  it("blocks self-excluded users", async () => {
    const db = createRowD1({ self_excluded: 1, cooling_off_until: null, deposit_limit_lkr: null });
    expect(await isUserRestrictedFromDeposits(db, 1003)).toEqual({
      restricted: true,
      reason: "self_excluded",
      until: null,
    });
  });

  it("blocks active cooling-off and allows expired cooling-off", async () => {
    const now = new Date("2026-12-30T00:00:00.000Z");
    const active = createRowD1({
      self_excluded: 0,
      cooling_off_until: "2026-12-31T00:00:00.000Z",
      deposit_limit_lkr: null,
    });
    const expired = createRowD1({
      self_excluded: 0,
      cooling_off_until: "2026-12-29T00:00:00.000Z",
      deposit_limit_lkr: null,
    });
    expect(await isUserRestrictedFromDeposits(active, 1004, now)).toEqual({
      restricted: true,
      reason: "cooling_off",
      until: "2026-12-31T00:00:00.000Z",
    });
    expect(await isUserRestrictedFromDeposits(expired, 1004, now)).toEqual({ restricted: false });
  });

  it("enforces personal deposit limit accurately", async () => {
    const db = createRowD1({ self_excluded: 0, cooling_off_until: null, deposit_limit_lkr: 5000 });
    expect(await checkPersonalDepositLimit(db, 1005, 5000)).toEqual({ exceeded: false, limitLkr: 5000 });
    expect(await checkPersonalDepositLimit(db, 1005, 5001)).toEqual({ exceeded: true, limitLkr: 5000 });
  });
});
