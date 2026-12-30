import { describe, expect, it } from "vitest";
import {
  clampPeriodDays,
  getSlDayRange,
  getSlPeriodWindow,
  getSlTodayRange,
  toSlDateString,
} from "../src/admin/period";
import { getDailyFinancialTrends, getStats } from "../src/db";
import { createD1Database } from "../src/sqlite-d1";

describe("Asia/Colombo period helper", () => {
  it("switches calendar day at 18:30:00Z (00:00 Asia/Colombo)", () => {
    expect(toSlDateString(new Date("2026-12-29T18:29:59Z"))).toBe("2026-12-29");
    expect(toSlDateString(new Date("2026-12-29T18:30:00Z"))).toBe("2026-12-30");
  });

  it("produces half-open UTC SQLite bounds for a Sri Lanka day", () => {
    const range = getSlDayRange("2026-12-30");
    expect(range).toEqual({
      dateStr: "2026-12-30",
      label: "Dec 30",
      startUtcSql: "2026-12-29 18:30:00",
      endUtcSql: "2026-12-30 18:30:00",
    });
  });

  it("clamps period days between 1 and 90", () => {
    expect(clampPeriodDays(0)).toBe(1);
    expect(clampPeriodDays(-5)).toBe(1);
    expect(clampPeriodDays(120)).toBe(90);
    expect(clampPeriodDays(Number.NaN)).toBe(7);
  });

  it("builds ordered calendar buckets ending on SL today", () => {
    const win = getSlPeriodWindow(7, new Date("2026-12-29T19:00:00Z"));
    expect(win.timezone).toBe("Asia/Colombo");
    expect(win.fromDate).toBe("2026-12-24");
    expect(win.toDate).toBe("2026-12-30");
    expect(win.buckets).toHaveLength(7);
    expect(win.startUtcSql).toBe("2026-12-23 18:30:00");
    expect(win.endUtcSql).toBe("2026-12-30 18:30:00");
  });

  it("getSlTodayRange uses SL midnight boundary", () => {
    const today = getSlTodayRange(new Date("2026-12-29T18:30:00Z"));
    expect(today.dateStr).toBe("2026-12-30");
  });
});

describe("getStats and getDailyFinancialTrends SL boundary accuracy", () => {
  it("buckets 18:29:59Z into Dec 29 and 18:30:00Z into Dec 30", async () => {
    const db = createD1Database(":memory:");
    await db
      .prepare(`INSERT INTO users (user_id, username, first_name, created_at) VALUES (?, ?, ?, ?)`)
      .bind(1, "u1", "Prev", "2026-12-29 18:29:59")
      .run();
    await db
      .prepare(`INSERT INTO users (user_id, username, first_name, created_at) VALUES (?, ?, ?, ?)`)
      .bind(2, "u2", "Today", "2026-12-29 18:30:00")
      .run();

    await db
      .prepare(
        `INSERT INTO deposits (user_id, player_id, amount, status, payment_method, created_at)
         VALUES (?, ?, ?, 'APPROVED', 'BOC', ?)`
      )
      .bind(1, "111", 100000, "2026-12-29 18:29:59")
      .run();
    await db
      .prepare(
        `INSERT INTO deposits (user_id, player_id, amount, status, payment_method, created_at)
         VALUES (?, ?, ?, 'APPROVED', 'BOC', ?)`
      )
      .bind(2, "222", 250000, "2026-12-29 18:30:00")
      .run();

    const now = new Date("2026-12-30T04:00:00Z"); // 09:30 AM SL on Dec 30
    const stats = await getStats(db, now);
    expect(stats.totalUsers).toBe(2);
    expect(stats.todayUsers).toBe(1);
    expect(stats.todayDepositsVolume).toBe(2500);
    expect(stats.approvedDepositsVolume).toBe(3500);

    const trends = await getDailyFinancialTrends(db, 2, now);
    expect(trends).toHaveLength(2);
    expect(trends[0].date).toBe("2026-12-29");
    expect(trends[0].approvedDepositVolume).toBe(1000);
    expect(trends[1].date).toBe("2026-12-30");
    expect(trends[1].approvedDepositVolume).toBe(2500);
  });
});
