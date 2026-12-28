import { describe, expect, it, vi } from "vitest";
import { createBot, executionContextStorage } from "../src/bot";
import { createD1Database } from "../src/sqlite-d1";
import {
  ANNOUNCEMENT_TEMPLATES,
  BRAND_NAME,
  TELEGRAM_MAX_CAPTION_LENGTH,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  buildPublicChannelMessageLink,
  calculateFairOdds,
  classifyScanFailureReason,
  computeLiveScoreContentKey,
  computeNextTipSlot,
  escapeHtml,
  renderAdminAnnouncement,
  renderDailyMatchPicks,
  renderLiveMatchCentre,
  renderMarketScanComplete,
  renderMarketScanServiceNotice,
  renderMarketValueAlert,
  renderPerformanceFallbackText,
  renderPerformancePhotoCaption,
  renderTransparentResultsUpdate,
  resolvePublicChannelTarget,
  splitHtmlMessage,
  truncateHtmlSafe,
  validateAdminAnnouncement,
  visibleTelegramLength,
} from "../src/telegram/templates";
import { processOddsIntelligence, type OddsEventLike } from "../src/bestOdds";
import { updateLiveScoresForActiveTips } from "../src/liveScores";
import { renderPerformanceScorecardPng, SCORECARD_HEIGHT, SCORECARD_WIDTH } from "../src/scorecardPng";
import {
  computeChronologicalProfitMetrics,
  getDetailedPerformanceReport,
  maybePostDailyPerformanceRecap,
  type DetailedPerformanceReport,
} from "../src/tipsPerformance";
import { updateTelegramMessageWithResults } from "../src/tipsSettlement";
import type { Env } from "../src/types";

const botUser = {
  id: 999,
  is_bot: true as const,
  first_name: "FastCash Test Bot",
  username: "fastcash_test_bot",
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  supports_guest_queries: false,
  needs_inline_query_location: false,
  has_topic_sidebar: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};

function makeSqliteEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createD1Database(":memory:"),
    BOT_TOKEN: "123456:TEST_TOKEN_DO_NOT_CALL_PROD",
    ADMIN_IDS: "1001",
    ADMIN_CHANNEL_ID: "-1009990001",
    WEBHOOK_SECRET: "test_webhook_secret_123456",
    ADMIN_API_SECRET: "test_admin_api_secret_123456",
    CHANNEL_USERNAME: "@fastcash_public_test",
    CHANNEL_URL: "https://t.me/fastcash_public_test",
    TIPS_CHANNEL_ID: "-1001112223",
    TIPS_CHANNEL_URL: "https://t.me/fastcash_public_test",
    BOT_USERNAME: "fastcash_test_bot",
    PUBLIC_BASE_URL: "https://fastcash.example.com",
    XBET_LINK: "https://1xbet.example.com",
    XBET_PROMO_CODE: "FASTX",
    MIN_TRANSACTION_LKR: "1000",
    MAX_TRANSACTION_LKR: "500000",
    DEPOSIT_INSTRUCTIONS: "Deposit instructions",
    ...overrides,
  };
}

describe("Shared HTML safety, length limits, routing guards & Sri Lanka time rollover", () => {
  it("escapes HTML special characters and prevents tag injection", () => {
    const raw = `<script>alert("xss")</script> & <a href="http://evil">Arsenal > Chelsea</a>`;
    const escaped = escapeHtml(raw);
    expect(escaped).not.toContain("<script>");
    expect(escaped).not.toContain("<a ");
    expect(escaped).toContain("&lt;script&gt;");
    expect(escaped).toContain("&amp;");
    expect(escaped).toContain("&quot;");
  });

  it("truncates and splits HTML safely without breaking mid-tag or mid-entity", () => {
    const html = `<b>Header &amp; Title</b>\n` + Array.from({ length: 120 }, (_, i) => `<i>Row ${i + 1}: Team A &lt;vs&gt; Team B — සිංහල</i>`).join("\n");
    const chunks = splitHtmlMessage(html, 500);
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(visibleTelegramLength(chunk)).toBeLessThanOrEqual(500);
      // Never ends with an unclosed tag or partial entity
      expect(chunk).not.toMatch(/<[^>]*$/);
      expect(chunk).not.toMatch(/&[a-z#0-9]+$/i);
    }

    const truncated = truncateHtmlSafe(`<b>Hello &amp; <i>World of Sports Analytics</i></b>`, 14);
    expect(visibleTelegramLength(truncated)).toBeLessThanOrEqual(14);
    expect(truncated).toContain("</i></b>");
    expect(truncated).not.toMatch(/&[a-z]+$/i);
  });

  it("computes next Sri Lanka scheduled slot including midnight, month-end, and year-end rollover", () => {
    // 2026-12-31 12:30 UTC = 2026-12-31 18:00 SL -> rolls over to 01 Jan 2027 08:00 SL
    const yearEnd = new Date("2026-12-31T12:30:00.000Z");
    expect(computeNextTipSlot("18:00", yearEnd)).toBe("08:00 SL (01 Jan)");
    expect(computeNextTipSlot("08:00", yearEnd)).toBe("12:00 SL (31 Dec)");
    expect(computeNextTipSlot("12:00", yearEnd)).toBe("18:00 SL (31 Dec)");

    // 2026-12-31 18:15 UTC = 2026-12-31 23:45 SL (past 18:00, before midnight)
    const lateNight = new Date("2026-12-31T18:15:00.000Z");
    expect(computeNextTipSlot(undefined, lateNight)).toBe("08:00 SL (01 Jan)");

    // 2026-12-31 18:45 UTC = 2027-01-01 00:15 SL (just after midnight -> same-day 08:00 SL!)
    const afterMidnight = new Date("2026-12-31T18:45:00.000Z");
    expect(computeNextTipSlot(undefined, afterMidnight)).toBe("08:00 SL (01 Jan)");
  });

  it("prevents public messages from routing to ADMIN_CHANNEL_ID and builds safe message links", () => {
    expect(
      resolvePublicChannelTarget({
        TIPS_CHANNEL_ID: "-100999",
        ADMIN_CHANNEL_ID: "-100999",
      })
    ).toBe("");
    expect(
      resolvePublicChannelTarget({
        TIPS_CHANNEL_ID: "-100111",
        ADMIN_CHANNEL_ID: "-100999",
      })
    ).toBe("-100111");

    expect(buildPublicChannelMessageLink({ CHANNEL_USERNAME: "@fast_xbet_official_tips" }, 452)).toBe(
      "https://t.me/fast_xbet_official_tips/452"
    );
    expect(buildPublicChannelMessageLink({ CHANNEL_URL: "https://t.me/+PrivateInviteHash" }, 452)).toBeNull();
  });
});

describe("Templates 01–07 pure rendering and edge-case handling", () => {
  it("Template 01: renders standard picks, escapes HTML, handles non-finite numbers and long Sinhala/English names", () => {
    const html = renderDailyMatchPicks({
      picks: [
        {
          eventId: "e1",
          sportKey: "soccer_epl",
          sportTitle: "English Premier League <2026>",
          homeTeam: "Very Long Football Club Name With Special <Chars> & සිංහල ".repeat(3),
          awayTeam: "Away United & Co.",
          commenceTime: "2026-12-28T15:00:00.000Z",
          market: "h2h",
          selection: "Very Long Football Club",
          bestOdds: 1.92,
          consensusProbability: 0.56,
          expectedValue: 0.075,
          bookmakerCount: 12,
        },
        {
          eventId: "e2",
          sportKey: "cricket_t20",
          sportTitle: "T20 Series",
          homeTeam: "Sri Lanka",
          awayTeam: "India",
          commenceTime: "invalid-date",
          market: "h2h",
          selection: "Sri Lanka",
          bestOdds: Number.NaN,
          consensusProbability: Number.POSITIVE_INFINITY,
          expectedValue: Number.NaN,
          bookmakerCount: 0,
        },
      ],
      slot: "12:00",
      date: "2026-12-28T06:30:00.000Z",
      recordedAt: "2026-12-28T06:30:00.000Z",
      hasAffiliateButtons: true,
    });

    expect(html).toContain(`<b>${BRAND_NAME}</b>`);
    expect(html).toContain("DAILY MATCH PICKS");
    expect(html).toContain("2 Qualified Picks");
    expect(html).toContain("&lt;2026&gt;");
    expect(html).not.toContain("<Chars>");
    expect(html).toContain("N/A");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Infinity");
    expect(html).not.toContain("⭐");
    expect(html).not.toContain("Accumulator");
    expect(html).toContain("affiliate");
    expect(visibleTelegramLength(html)).toBeLessThanOrEqual(TELEGRAM_MAX_MESSAGE_LENGTH);
  });

  it("Template 02: distinguishes zero qualifying picks from API/rate-limit/incomplete failures without leaking secrets", () => {
    const emptyScan = renderMarketScanComplete({
      slot: "08:00",
      now: new Date("2026-12-28T02:30:00.000Z"),
      scannedMatches: 35,
      sportsChecked: 5,
      qualifiedPicks: 0,
      status: "NO_QUALIFYING_PICKS",
    });
    expect(emptyScan).toContain("MARKET SCAN COMPLETE");
    expect(emptyScan).toContain("Matches Scanned: <b>35</b>");
    expect(emptyScan).toContain("Next Update: <b>12:00 SL (28 Dec)</b>");

    expect(classifyScanFailureReason("HTTP 429 rate limit exceeded")).toBe("RATE_LIMITED");
    expect(classifyScanFailureReason("Stale odds expired")).toBe("STALE_DATA");
    expect(classifyScanFailureReason("Partial timeout on feed")).toBe("INCOMPLETE_SCAN");
    expect(classifyScanFailureReason("All 3 Odds API feed(s) failed: key=SECRET_123")).toBe("API_ERROR");

    const errNotice = renderMarketScanServiceNotice({
      slot: "18:00",
      now: new Date("2026-12-28T12:30:00.000Z"),
      status: "API_ERROR",
    });
    expect(errNotice).toContain("MARKET DATA UNAVAILABLE");
    expect(errNotice).not.toContain("MARKET SCAN COMPLETE");
    expect(errNotice).not.toContain("SECRET_123");
    expect(errNotice).toContain("08:00 SL (29 Dec)");
  });

  it("Template 03: displays WON, LOST, VOID, PENDING picks, handles 0 settled without divide-by-zero, preserves published odds", () => {
    const partialHtml = renderTransparentResultsUpdate({
      publishedDate: "2026-12-28",
      sessionSlot: "08:00",
      updatedAt: "2026-12-28T10:00:00.000Z",
      picks: [
        { homeTeam: "Team A", awayTeam: "Team B", selection: "Team A", market: "h2h", publishedOdds: 1.9, consensusProbability: 0.55, expectedValue: 0.045, scoreHome: "2", scoreAway: "0", result: "WON" },
        { homeTeam: "Team C", awayTeam: "Team D", selection: "Team C", market: "h2h", publishedOdds: 2.05, scoreHome: "0", scoreAway: "0", result: "LOST" },
        { homeTeam: "Team E", awayTeam: "Team F", selection: "Team E", market: "h2h", publishedOdds: 1.75, scoreHome: null, scoreAway: null, result: "VOID" },
        { homeTeam: "Team G", awayTeam: "Team H", selection: "Team G", market: "h2h", publishedOdds: 1.82, scoreHome: null, scoreAway: null, result: "PENDING" },
      ],
    });
    expect(partialHtml).toContain("DAILY PICKS — LIVE RESULTS");
    expect(partialHtml).toContain("Session in progress (1 unsettled)");
    expect(partialHtml).toContain("✅ Won: <b>1</b>");
    expect(partialHtml).toContain("❌ Lost: <b>1</b>");
    expect(partialHtml).toContain("⚪ Void: <b>1</b>");
    expect(partialHtml).toContain("⏳ Pending: <b>1</b>");
    expect(partialHtml).toContain("Published Odds: <b>1.90</b>");
    expect(partialHtml).toContain("Score: <b>0 - 0</b>");
    expect(partialHtml).toContain("Score: <b>Void / No official score</b>");
    expect(partialHtml).toContain("Score: <b>Awaiting verification</b>");
    expect(partialHtml).toContain("Settled Win Rate: <b>50.0%</b> (1/2)");

    const zeroSettledHtml = renderTransparentResultsUpdate({
      publishedDate: "2026-12-28",
      sessionSlot: "08:00",
      picks: [
        { homeTeam: "Team A", awayTeam: "Team B", selection: "Team A", publishedOdds: 1.85, scoreHome: null, scoreAway: null, result: "VOID" },
      ],
    });
    expect(zeroSettledHtml).toContain("Settled Win Rate: <b>N/A</b>");
    expect(zeroSettledHtml).not.toContain("NaN");
  });

  it("Template 04: computes accurate Fair Odds & EV and clearly discloses market best vs affiliate", () => {
    expect(calculateFairOdds(0.5)).toBeCloseTo(2.0, 5);
    expect(calculateFairOdds(0)).toBeNull();
    expect(calculateFairOdds(Number.NaN)).toBeNull();

    const alertHtml = renderMarketValueAlert({
      sportKey: "soccer_epl",
      sportTitle: "English Premier League",
      homeTeam: "Liverpool",
      awayTeam: "Everton",
      market: "h2h",
      selection: "Liverpool",
      bestOdds: 2.1,
      bestBookmaker: "Pinnacle",
      consensusProbability: 0.55,
      expectedValue: 0.55 * 2.1 - 1,
      bookmakerCount: 8,
      observedAt: "2026-12-28T10:00:00.000Z",
      hasAffiliateLink: true,
    });
    expect(alertHtml).toContain("MARKET VALUE ALERT");
    expect(alertHtml).toContain("Best Odds: <b>2.10</b>");
    expect(alertHtml).toContain("Estimated Fair Odds: <b>1.82</b>");
    expect(alertHtml).toContain("Market Consensus: <b>55.0%</b>");
    expect(alertHtml).toContain("Estimated EV: <b>+15.5%</b>");
    expect(alertHtml).toContain("Bookmaker: <b>Pinnacle</b>");
    expect(alertHtml).toContain("partner link below may offer different odds (Affiliate)");
  });

  it("Template 05: distinguishes null scores from genuine 0 - 0 and renders postponed/cancelled/FT statuses", () => {
    const nullScore = renderLiveMatchCentre({
      sportKey: "soccer_epl",
      sportTitle: "Premier League",
      homeTeam: "Arsenal",
      awayTeam: "Chelsea",
      scoreHome: null,
      scoreAway: null,
      statusText: "POSTPONED",
    });
    expect(nullScore).toContain("⏸️ POSTPONED");
    expect(nullScore).toContain("Score unavailable");
    expect(nullScore).not.toContain("0 : 0");

    const zeroZero = renderLiveMatchCentre({
      sportKey: "soccer_epl",
      sportTitle: "Premier League",
      homeTeam: "Arsenal",
      awayTeam: "Chelsea",
      scoreHome: "0",
      scoreAway: "0",
      completed: true,
      statusText: "FT",
    });
    expect(zeroZero).toContain("🏁 FULL TIME");
    expect(zeroZero).toContain("0 : 0");
    expect(zeroZero).not.toContain("Score unavailable");

    const cancelled = renderLiveMatchCentre({
      sportKey: "tennis_atp",
      sportTitle: "ATP Tour",
      homeTeam: "Player A",
      awayTeam: "Player B",
      statusText: "CANCELLED",
    });
    expect(cancelled).toContain("🚫 CANCELLED");
    expect(computeLiveScoreContentKey({ sportKey: "soccer_epl", homeTeam: "A", awayTeam: "B", scoreHome: null, scoreAway: null, statusText: "LIVE" })).not.toBe(
      computeLiveScoreContentKey({ sportKey: "soccer_epl", homeTeam: "A", awayTeam: "B", scoreHome: "0", scoreAway: "0", statusText: "LIVE" })
    );
  });

  it("Template 06: keeps photo caption <= 1024 chars and fallback text <= 4096 chars with all periods", () => {
    const period = { wonPicks: 10, lostPicks: 5, voidPicks: 1, pendingPicks: 2, pickWinRatePct: 66.7, netUnits: 3.5, roiPct: 23.3 };
    const caption = renderPerformancePhotoCaption({
      reportDate: "2026-12-28",
      today: period,
      days7: period,
      days30: period,
      monthToDate: period,
      recentForm: ["W", "L", "W", "V"],
      maxDrawdownUnits: 1.5,
    });
    expect(visibleTelegramLength(caption)).toBeLessThanOrEqual(TELEGRAM_MAX_CAPTION_LENGTH);
    expect(caption).toContain("10W / 5L / 1V / 2P");
    expect(caption).toContain("66.7%");
    expect(caption).toContain("+23.3%");

    const fallback = renderPerformanceFallbackText({
      reportDate: "2026-12-28",
      today: period,
      days7: period,
      days30: period,
      monthToDate: period,
      recentForm: ["W", "L", "W", "V"],
      maxDrawdownUnits: 1.5,
    });
    expect(visibleTelegramLength(fallback)).toBeLessThanOrEqual(TELEGRAM_MAX_MESSAGE_LENGTH);
    expect(fallback).toContain("Calendar Month-to-Date");
    expect(fallback).toContain("-1.50u");
  });

  it("Template 07: validates all 5 announcement types, length limits, and HTML escaping", () => {
    expect(Object.keys(ANNOUNCEMENT_TEMPLATES)).toHaveLength(5);
    const ok = validateAdminAnnouncement({
      templateType: "important",
      title: "Odds Feed <Notice> & Update",
      content: "සිංහල දැනුම්දීම <b>test</b>",
    });
    expect(ok.valid).toBe(true);
    expect(ok.renderedHtml).toContain("FAST X CASH · OFFICIAL");
    expect(ok.renderedHtml).toContain("&lt;Notice&gt;");
    expect(ok.renderedHtml).toContain("&lt;b&gt;test&lt;/b&gt;");

    const tooLong = validateAdminAnnouncement({
      templateType: "custom",
      content: "A".repeat(4200),
    });
    expect(tooLong.valid).toBe(false);
    expect(tooLong.error).toContain("4096");

    const missingTitle = validateAdminAnnouncement({
      templateType: "announcement",
      title: "   ",
      content: "Body",
    });
    expect(missingTitle.valid).toBe(false);

    const customNoTitle = renderAdminAnnouncement({ templateType: "custom", content: "Direct message" });
    expect(customNoTitle).toContain("Direct message");
  });
});

describe("Integration: Settlement idempotency, Value Alerts stale/dedup, Live Score edit-in-place & recovery", () => {
  it("handles Telegram 'message is not modified' idempotently during settlement edit", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, description: "Bad Request: message is not modified" }), { status: 400 })
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const env = makeSqliteEnv();
      const ok = await updateTelegramMessageWithResults(
        env,
        555,
        [{
          tip_post_id: 1,
          event_id: "ev-1",
          sport_key: "soccer_epl",
          home_team: "Arsenal",
          away_team: "Chelsea",
          selection: "Arsenal",
          market: "h2h",
          odds: 1.85,
          result: "WON",
          score_home: "2",
          score_away: "1",
          completed: 1,
        }],
        "WON",
        {
          scheduledKey: "2026-12-28:12:00",
          slotTime: "12:00",
          tipsJson: JSON.stringify([{ eventId: "ev-1", marketProbability: 0.58, valueScore: 0.073, odds: 1.85 }]),
        }
      );
      expect(ok).toBe(true);
      const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
      expect(body.parse_mode).toBe("HTML");
      expect(body.text).toContain("Published Odds: <b>1.85</b>");
      expect(body.text).toContain("Consensus: <b>58.0%</b>");
      expect(body.text).toContain("Estimated EV: <b>+7.3%</b>");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("blocks stale odds and deduplicates value alerts on real SQLite D1", async () => {
    const env = makeSqliteEnv({ TIPS_MAX_STALE_HOURS: "6" });
    const future = new Date(Date.now() + 4 * 3600_000).toISOString();
    const staleTs = new Date(Date.now() - 12 * 3600_000).toISOString();
    const freshTs = new Date(Date.now() - 5 * 60_000).toISOString();

    const staleEvent: OddsEventLike = {
      id: "stale_evt_1",
      sport_key: "soccer_epl",
      sport_title: "English Premier League",
      commence_time: future,
      home_team: "Arsenal",
      away_team: "Chelsea",
      bookmakers: [
        { key: "b1", title: "Pinnacle", last_update: staleTs, markets: [{ key: "h2h", outcomes: [{ name: "Arsenal", price: 1.72 }, { name: "Draw", price: 3.7 }, { name: "Chelsea", price: 5.1 }] }] },
        { key: "b2", title: "Bet365", last_update: staleTs, markets: [{ key: "h2h", outcomes: [{ name: "Arsenal", price: 1.74 }, { name: "Draw", price: 3.65 }, { name: "Chelsea", price: 4.95 }] }] },
        { key: "b3", title: "1xBet", last_update: staleTs, markets: [{ key: "h2h", outcomes: [{ name: "Arsenal", price: 1.98 }, { name: "Draw", price: 3.6 }, { name: "Chelsea", price: 4.8 }] }] },
      ],
    };

    const freshEvent: OddsEventLike = {
      ...staleEvent,
      id: "fresh_evt_1",
      bookmakers: staleEvent.bookmakers.map((b) => ({ ...b, last_update: freshTs })),
    };

    const tgCalls: any[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        tgCalls.push(JSON.parse(String(init?.body || "{}")));
        return new Response(JSON.stringify({ ok: true, result: { message_id: 700 + tgCalls.length } }), { status: 200 });
      })
    );

    try {
      const staleRes = await processOddsIntelligence(env, [staleEvent]);
      expect(staleRes.alertsSent).toBe(0);
      expect(tgCalls).toHaveLength(0);

      const freshRes = await processOddsIntelligence(env, [freshEvent]);
      expect(freshRes.alertsSent).toBe(1);
      expect(tgCalls).toHaveLength(1);
      expect(tgCalls[0].parse_mode).toBe("HTML");
      expect(tgCalls[0].text).toContain("MARKET VALUE ALERT");

      // Second run must deduplicate cleanly
      const dupRes = await processOddsIntelligence(env, [freshEvent]);
      expect(dupRes.alertsSent).toBe(0);
      expect(tgCalls).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("edits live score message in place on score change, skips unchanged runs, and recovers once if deleted", async () => {
    const env = makeSqliteEnv();
    const kickoff = new Date(Date.now() - 45 * 60_000).toISOString();

    await env.DB.prepare(`
      INSERT INTO tip_posts (scheduled_key, slot_time, status, event_id, sport_key, sport_title, home_team, away_team, commence_time, market, selection, odds, result, tips_json)
      VALUES ('2026-12-28:12:00', '12:00', 'POSTED', 'live_e1', 'soccer_epl', 'Premier League', 'Arsenal', 'Chelsea', ?, 'h2h', 'Arsenal', 1.85, 'PENDING', ?)
    `).bind(
      kickoff,
      JSON.stringify([{ eventId: "live_e1", sportKey: "soccer_epl", homeTeam: "Arsenal", awayTeam: "Chelsea" }])
    ).run();

    await env.DB.prepare(`
      INSERT INTO live_score_cache (event_id, sport_key, sport_title, home_team, away_team, commence_time, score_home, score_away, completed, status_text, is_live, fetched_at)
      VALUES ('live_e1', 'soccer_epl', 'Premier League', 'Arsenal', 'Chelsea', ?, '0', '0', 0, 'LIVE', 1, datetime('now'))
    `).bind(kickoff).run();

    const calls: Array<{ method: string; body: any }> = [];
    let forceDeletedOnce = false;

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const method = url.split("/").pop() || "";
        const body = JSON.parse(String(init?.body || "{}"));
        calls.push({ method, body });
        if (method === "editMessageText" && forceDeletedOnce) {
          forceDeletedOnce = false;
          return new Response(JSON.stringify({ ok: false, description: "Bad Request: message to edit not found" }), { status: 400 });
        }
        return new Response(JSON.stringify({ ok: true, result: { message_id: 800 + calls.length } }), { status: 200 });
      })
    );

    try {
      // 1st run: sends initial 0:0 LIVE message and persists message_id=801
      const r1 = await updateLiveScoresForActiveTips(env, new Set(["soccer_epl"]));
      expect(r1.channelNotifications).toBe(1);
      expect(calls).toHaveLength(1);
      expect(calls[0].method).toBe("sendMessage");
      expect(calls[0].body.text).toContain("0 : 0");
      expect(calls[0].body.text).toContain("🔴 LIVE");

      // 2nd run (unchanged): 0 Telegram API calls
      const r2 = await updateLiveScoresForActiveTips(env, new Set(["soccer_epl"]));
      expect(r2.channelNotifications).toBe(0);
      expect(calls).toHaveLength(1);

      // Score changes to 1-0 -> edits existing message_id=801 in place
      await env.DB.prepare(`UPDATE live_score_cache SET score_home='1', score_away='0' WHERE event_id='live_e1'`).run();
      const r3 = await updateLiveScoresForActiveTips(env, new Set(["soccer_epl"]));
      expect(r3.channelNotifications).toBe(1);
      expect(calls).toHaveLength(2);
      expect(calls[1].method).toBe("editMessageText");
      expect(calls[1].body.message_id).toBe(801);
      expect(calls[1].body.text).toContain("1 : 0");

      // Match finishes 2-0, but original message was deleted -> recovers with ONE replacement sendMessage, then skips retry
      await env.DB.prepare(`UPDATE live_score_cache SET score_home='2', score_away='0', completed=1, status_text='FT' WHERE event_id='live_e1'`).run();
      forceDeletedOnce = true;
      const r4 = await updateLiveScoresForActiveTips(env, new Set(["soccer_epl"]));
      expect(r4.channelNotifications).toBe(1);
      expect(calls[2].method).toBe("editMessageText");
      expect(calls[3].method).toBe("sendMessage");
      expect(calls[3].body.text).toContain("🏁 FULL TIME");

      // Retry with same FT state must NOT send duplicate replacement
      const r5 = await updateLiveScoresForActiveTips(env, new Set(["soccer_epl"]));
      expect(r5.channelNotifications).toBe(0);
      expect(calls).toHaveLength(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Performance math, PNG scorecard variants & photo fallback", () => {
  it("computes accurate win rate, ROI, calendar month-to-date, profit series & max drawdown", async () => {
    const chrono = computeChronologicalProfitMetrics([
      { result: "WON", odds: 2.0, settled_at: "2026-12-01T10:00:00Z" },  // +1.00 (peak 1.00)
      { result: "LOST", odds: 1.8, settled_at: "2026-12-02T10:00:00Z" }, // 0.00 (dd 1.00)
      { result: "LOST", odds: 1.9, settled_at: "2026-12-03T10:00:00Z" }, // -1.00 (dd 2.00)
      { result: "VOID", odds: 1.7, settled_at: "2026-12-04T10:00:00Z" }, // excluded
      { result: "WON", odds: 2.5, settled_at: "2026-12-05T10:00:00Z" },  // +0.50 (dd 2.00)
    ]);
    expect(chrono.profitSeries).toHaveLength(4);
    expect(chrono.profitSeries[3].cumulativeUnits).toBe(0.5);
    expect(chrono.maxDrawdownUnits).toBe(2);

    // Insufficient data returns empty series & null drawdown (never fabricates)
    const sparse = computeChronologicalProfitMetrics([{ result: "WON", odds: 1.9 }]);
    expect(sparse.profitSeries).toEqual([]);
    expect(sparse.maxDrawdownUnits).toBeNull();

    const env = makeSqliteEnv();
    await env.DB.prepare(`
      INSERT INTO tip_posts (id, scheduled_key, slot_time, status, result, posted_at, settled_at)
      VALUES (1, '2026-12-28:08:00', '08:00', 'POSTED', 'PARTIAL', '2026-12-28 08:00:00', '2026-12-28 10:00:00')
    `).run();
    await env.DB.prepare(`
      INSERT INTO tip_results (tip_post_id, event_id, sport_key, sport_title, home_team, away_team, selection, market, odds, result, completed, settled_at, created_at)
      VALUES
        (1, 'e1', 'soccer_epl', 'EPL', 'A', 'B', 'A', 'h2h', 2.0, 'WON', 1, '2026-12-28 08:00:00', '2026-12-28 08:00:00'),
        (1, 'e2', 'soccer_epl', 'EPL', 'C', 'D', 'C', 'h2h', 1.8, 'LOST', 1, '2026-12-28 09:00:00', '2026-12-28 08:00:00'),
        (1, 'e3', 'soccer_epl', 'EPL', 'E', 'F', 'E', 'h2h', 1.7, 'VOID', 1, '2026-12-28 10:00:00', '2026-12-28 08:00:00'),
        (1, 'e4', 'soccer_epl', 'EPL', 'G', 'H', 'G', 'h2h', 1.9, 'PENDING', 0, NULL, '2026-12-28 08:00:00')
    `).run();

    const report = await getDetailedPerformanceReport(env, { todaySlDate: "2026-12-28" });
    expect(report.today.wonPicks).toBe(1);
    expect(report.today.lostPicks).toBe(1);
    expect(report.today.voidPicks).toBe(1);
    expect(report.today.pendingPicks).toBe(1);
    expect(report.today.pickWinRatePct).toBe(50);
    expect(report.today.netUnits).toBe(0);
    expect(report.today.roiPct).toBe(0);
    expect(report.monthToDate?.wonPicks).toBe(1);
    expect(report.profitSeries).toHaveLength(2);
    expect(report.maxDrawdownUnits).toBe(1);
  });

  it("renders PNG scorecards for positive ROI, negative ROI, and empty history, and falls back to sendMessage when sendPhoto fails", async () => {
    const emptyWin = { label: "Today", posts: 0, wonPosts: 0, lostPosts: 0, partialPosts: 0, picks: 0, wonPicks: 0, lostPicks: 0, voidPicks: 0, pendingPicks: 0, winRatePct: 0, pickWinRatePct: 0, netUnits: 0, roiPct: 0, avgOdds: 0 };
    const negWin = { ...emptyWin, picks: 10, wonPicks: 4, lostPicks: 6, pickWinRatePct: 40, netUnits: -2.4, roiPct: -24 };

    const negReport: DetailedPerformanceReport = {
      today: negWin, days7: negWin, days30: negWin, monthToDate: negWin, allTime: negWin,
      bySport: [], recentForm: ["L", "L", "W"],
      profitSeries: [{ date: "2026-12-27", cumulativeUnits: -1 }, { date: "2026-12-28", cumulativeUnits: -2.4 }],
      maxDrawdownUnits: 2.4, generatedAt: "2026-12-28T18:00:00Z",
    };
    const emptyReport: DetailedPerformanceReport = {
      today: emptyWin, days7: emptyWin, days30: emptyWin, monthToDate: emptyWin, allTime: emptyWin,
      bySport: [], recentForm: [], profitSeries: [], maxDrawdownUnits: null, generatedAt: "2026-12-28T18:00:00Z",
    };

    for (const rep of [negReport, emptyReport]) {
      const png = await renderPerformanceScorecardPng(rep, "2026-12-28");
      const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
      expect(view.getUint32(16, false)).toBe(SCORECARD_WIDTH);
      expect(view.getUint32(20, false)).toBe(SCORECARD_HEIGHT);
    }

    // Photo fallback test on SQLite D1
    const env = makeSqliteEnv();
    await env.DB.prepare(`
      INSERT INTO tip_posts (id, scheduled_key, slot_time, status, result, posted_at, settled_at)
      VALUES (1, '2026-12-28:08:00', '08:00', 'POSTED', 'WON', datetime('now'), datetime('now'))
    `).run();
    await env.DB.prepare(`
      INSERT INTO tip_results (tip_post_id, event_id, sport_key, sport_title, home_team, away_team, selection, market, odds, result, completed, settled_at)
      VALUES (1, 'e1', 'soccer_epl', 'EPL', 'A', 'B', 'A', 'h2h', 2.1, 'WON', 1, datetime('now'))
    `).run();

    const endpoints: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        const ep = url.split("/").pop() || "";
        endpoints.push(ep);
        if (ep === "sendPhoto") {
          return new Response(JSON.stringify({ ok: false, description: "Bad Request: photo upload error" }), { status: 400 });
        }
        return new Response(JSON.stringify({ ok: true, result: { message_id: 999 } }), { status: 200 });
      })
    );

    try {
      const fixedNow = new Date("2026-12-28T18:07:00.000Z"); // 23:37 SL
      const res = await maybePostDailyPerformanceRecap(env, fixedNow);
      expect(res.posted).toBe(true);
      expect(endpoints).toEqual(["sendPhoto", "sendMessage"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Template 07: Admin channel publication workflow (auth, preview, edit, cancel, duplicate-click guard)", () => {
  async function createHarness(envOverrides?: Partial<Env>) {
    const env = makeSqliteEnv(envOverrides);
    const bot = createBot(env);
    bot.botInfo = botUser;
    const apiCalls: Array<{ method: string; payload: any }> = [];
    let msgCounter = 100;

    bot.api.config.use(async (_prev, method, payload) => {
      apiCalls.push({ method, payload });
      if (method === "sendMessage") {
        msgCounter += 1;
        return { ok: true, result: { message_id: msgCounter, chat: { id: (payload as any).chat_id } } } as never;
      }
      return { ok: true, result: true } as never;
    });

    let updateId = 5000;
    const sendCb = async (userId: number, data: string) => {
      updateId += 1;
      await executionContextStorage.run({ env }, () =>
        bot.handleUpdate({
          update_id: updateId,
          callback_query: {
            id: `cb-${updateId}`,
            chat_instance: "test",
            message: { message_id: 50, date: 1700000000, chat: { id: userId, type: "private", first_name: "User" } },
            from: { id: userId, is_bot: false, first_name: "User" },
            data,
          },
        })
      );
    };
    const sendText = async (userId: number, text: string) => {
      updateId += 1;
      await executionContextStorage.run({ env }, () =>
        bot.handleUpdate({
          update_id: updateId,
          message: {
            message_id: updateId,
            date: 1700000000,
            chat: { id: userId, type: "private", first_name: "Admin" },
            from: { id: userId, is_bot: false, first_name: "Admin" },
            text,
          },
        })
      );
    };

    return { env, apiCalls, sendCb, sendText };
  }

  it("blocks non-admins on admin_channel_post and all chpost callbacks", async () => {
    const { apiCalls, sendCb } = await createHarness();
    await sendCb(9999, "admin_channel_post");
    await sendCb(9999, "chpost:tpl:announcement");
    await sendCb(9999, "chpost:pub:abc123");

    const alerts = apiCalls.filter((c) => c.method === "answerCallbackQuery" && c.payload?.text === "Admin access required");
    expect(alerts.length).toBeGreaterThanOrEqual(3);
    expect(apiCalls.some((c) => c.method === "sendMessage" && c.payload?.chat_id === "@fastcash_public_test")).toBe(false);
  });

  it("executes full template -> title -> content -> preview -> edit -> publish flow and prevents duplicate clicks", async () => {
    const { apiCalls, sendCb, sendText } = await createHarness();

    const lastMsg = () => [...apiCalls].reverse().find((c) => c.method === "sendMessage" || c.method === "editMessageText")!;

    // 1. Open template menu
    await sendCb(1001, "admin_channel_post");
    expect(JSON.stringify(lastMsg().payload)).toContain("chpost:tpl:announcement");

    // 2. Select Maintenance Notice
    await sendCb(1001, "chpost:tpl:maintenance");
    expect(String(lastMsg().payload.text)).toContain("Step 1/2");

    // 3. Enter Title & Content -> renders preview
    await sendText(1001, "System Upgrade");
    await sendText(1001, "Initial body text <script>alert(1)</script>");
    const previewCall = lastMsg();
    expect(String(previewCall.payload.text)).toContain("PREVIEW — MAINTENANCE NOTICE");
    expect(String(previewCall.payload.text)).toContain("&lt;script&gt;");

    const kbJson = JSON.stringify(previewCall.payload.reply_markup);
    const pubMatch = kbJson.match(/chpost:pub:([a-f0-9]+)/);
    const editTitleMatch = kbJson.match(/chpost:editt:([a-f0-9]+)/);
    expect(pubMatch).not.toBeNull();
    expect(editTitleMatch).not.toBeNull();
    const draftId = pubMatch![1];

    // 4. Edit Title from preview -> updates preview cleanly
    await sendCb(1001, `chpost:editt:${draftId}`);
    await sendText(1001, "Updated System Upgrade");
    const updatedPreview = lastMsg();
    expect(String(updatedPreview.payload.text)).toContain("Updated System Upgrade");

    // 5. Publish once -> posts to public channel (never ADMIN_CHANNEL_ID) and returns link
    await sendCb(1001, `chpost:pub:${draftId}`);
    const publicPosts = apiCalls.filter((c) => c.method === "sendMessage" && c.payload?.chat_id === "@fastcash_public_test");
    expect(publicPosts).toHaveLength(1);
    expect(publicPosts[0].payload.parse_mode).toBe("HTML");
    expect(publicPosts[0].payload.text).toContain("FAST X CASH · OFFICIAL");
    expect(publicPosts[0].payload.text).toContain("Updated System Upgrade");
    expect(apiCalls.some((c) => c.payload?.chat_id === "-1009990001")).toBe(false);

    // Confirmation includes public link
    const confirmCall = apiCalls.find((c) => String(c.payload?.text || "").includes("Published to Public Channel"));
    expect(confirmCall).toBeDefined();
    expect(String(confirmCall?.payload?.text)).toContain("https://t.me/fastcash_public_test/");

    // 6. Repeated publish click with same draftId MUST NOT send a duplicate post
    await sendCb(1001, `chpost:pub:${draftId}`);
    const publicPostsAfterDup = apiCalls.filter((c) => c.method === "sendMessage" && c.payload?.chat_id === "@fastcash_public_test");
    expect(publicPostsAfterDup).toHaveLength(1);
  });

  it("supports cancellation cleanly without posting to the public channel", async () => {
    const { apiCalls, sendCb, sendText } = await createHarness();
    await sendCb(1001, "admin_channel_post");
    await sendCb(1001, "chpost:tpl:custom");
    await sendText(1001, "Free-form test post");

    const previewCall = apiCalls[apiCalls.length - 1];
    const cancelMatch = JSON.stringify(previewCall.payload.reply_markup).match(/chpost:can:([a-f0-9]+)/);
    expect(cancelMatch).not.toBeNull();

    await sendCb(1001, `chpost:can:${cancelMatch![1]}`);
    expect(apiCalls.some((c) => c.method === "sendMessage" && c.payload?.chat_id === "@fastcash_public_test")).toBe(false);
  });

  it("refuses to publish when channel target accidentally equals ADMIN_CHANNEL_ID", async () => {
    const { apiCalls, sendCb } = await createHarness({
      CHANNEL_USERNAME: "-1009990001",
      TIPS_CHANNEL_ID: "-1009990001",
      ADMIN_CHANNEL_ID: "-1009990001",
    });
    await sendCb(1001, "admin_channel_post");
    const errMsg = [...apiCalls].reverse().find((c) => c.method === "sendMessage" || c.method === "editMessageText");
    expect(String(errMsg?.payload?.text)).toContain("conflicts with ADMIN_CHANNEL_ID");
  });
});
