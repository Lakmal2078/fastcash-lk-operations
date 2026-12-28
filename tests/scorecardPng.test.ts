import { describe, expect, it } from "vitest";
import { renderPerformanceScorecardPng, SCORECARD_HEIGHT, SCORECARD_WIDTH } from "../src/scorecardPng";
import type { DetailedPerformanceReport } from "../src/tipsPerformance";

describe("renderPerformanceScorecardPng", () => {
  it("renders a valid 1000x960 FASTCASH LK PNG scorecard with non-empty compressed payload", async () => {
    const report: DetailedPerformanceReport = {
      today: {
        label: "Today",
        posts: 0,
        wonPosts: 0,
        lostPosts: 0,
        partialPosts: 0,
        picks: 0,
        wonPicks: 0,
        lostPicks: 0,
        voidPicks: 0,
        pendingPicks: 0,
        winRatePct: 0,
        pickWinRatePct: 0,
        netUnits: 0,
        roiPct: 0,
        avgOdds: 0,
      },
      days7: {
        label: "7 Days",
        posts: 1,
        wonPosts: 0,
        lostPosts: 0,
        partialPosts: 1,
        picks: 2,
        wonPicks: 1,
        lostPicks: 1,
        voidPicks: 0,
        pendingPicks: 0,
        winRatePct: 50,
        pickWinRatePct: 50,
        netUnits: -0.41,
        roiPct: -20.5,
        avgOdds: 1.59,
      },
      days30: {
        label: "30 Days",
        posts: 30,
        wonPosts: 18,
        lostPosts: 10,
        partialPosts: 2,
        picks: 88,
        wonPicks: 55,
        lostPicks: 33,
        voidPicks: 0,
        pendingPicks: 0,
        winRatePct: 62.5,
        pickWinRatePct: 62.5,
        netUnits: 0.62,
        roiPct: 0.7,
        avgOdds: 1.68,
      },
      allTime: {
        label: "All Time",
        posts: 30,
        wonPosts: 18,
        lostPosts: 10,
        partialPosts: 2,
        picks: 88,
        wonPicks: 55,
        lostPicks: 33,
        voidPicks: 0,
        pendingPicks: 0,
        winRatePct: 62.5,
        pickWinRatePct: 62.5,
        netUnits: 0.62,
        roiPct: 0.7,
        avgOdds: 1.68,
      },
      bySport: [],
      recentForm: ["L", "W", "W", "W", "W", "W", "L", "L"],
      generatedAt: "2026-12-27T11:55:00.000Z",
    };

    const png = await renderPerformanceScorecardPng(report, "2026-12-27");
    expect(png.byteLength).toBeGreaterThan(2000);
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(view.getUint32(16, false)).toBe(SCORECARD_WIDTH);
    expect(view.getUint32(20, false)).toBe(SCORECARD_HEIGHT);
  });
});
