import type { Env } from "./types";
import { MONTHLY_TOTAL_BUDGET, currentUtcMonth } from "./oddsCreditManager";
import { renderPerformanceScorecardPng } from "./scorecardPng";
import {
  renderPerformanceFallbackText,
  renderPerformancePhotoCaption,
  resolvePublicChannelTarget,
  sendTelegramHtmlMessage,
} from "./telegram/templates";

export interface PerformanceWindowStats {
  label: string;
  posts: number;
  wonPosts: number;
  lostPosts: number;
  partialPosts: number;
  picks: number;
  wonPicks: number;
  lostPicks: number;
  voidPicks: number;
  pendingPicks: number;
  winRatePct: number;
  pickWinRatePct: number;
  netUnits: number;
  roiPct: number;
  avgOdds: number;
}

export interface SportPerformanceItem {
  sportKey: string;
  sportTitle: string;
  picks: number;
  wonPicks: number;
  lostPicks: number;
  voidPicks: number;
  winRatePct: number;
  netUnits: number;
  roiPct: number;
}

export interface ProfitChartPoint {
  date: string;
  cumulativeUnits: number;
}

export interface DetailedPerformanceReport {
  today: PerformanceWindowStats;
  days7: PerformanceWindowStats;
  days30: PerformanceWindowStats;
  monthToDate?: PerformanceWindowStats;
  allTime: PerformanceWindowStats;
  bySport: SportPerformanceItem[];
  recentForm: Array<"W" | "L" | "V">;
  profitSeries?: ProfitChartPoint[];
  maxDrawdownUnits?: number | null;
  generatedAt: string;
}

/**
 * Computes chronological cumulative simulated profit (1u flat stake per decisive settled pick)
 * and peak-to-trough maximum drawdown from actual settled tip results.
 * Never fabricates data: returns empty series & null drawdown when < 2 decisive points exist.
 */
export function computeChronologicalProfitMetrics(
  settledRows: Array<{ result?: string | null; odds?: number | null; settled_at?: string | null; created_at?: string | null }>
): { profitSeries: ProfitChartPoint[]; maxDrawdownUnits: number | null } {
  const decisive = settledRows.filter((r) => {
    const res = String(r?.result || "").toUpperCase();
    return res === "WON" || res === "LOST";
  });

  if (decisive.length < 2) {
    return { profitSeries: [], maxDrawdownUnits: null };
  }

  let cumulative = 0;
  let peak = 0;
  let maxDrawdown = 0;
  const series: ProfitChartPoint[] = [];

  for (const row of decisive) {
    const res = String(row.result || "").toUpperCase();
    const rawOdds = Number(row.odds);
    const delta = res === "WON" ? (Number.isFinite(rawOdds) && rawOdds > 1 ? rawOdds - 1 : 0) : -1;
    cumulative += delta;
    if (cumulative > peak) peak = cumulative;
    const dd = peak - cumulative;
    if (dd > maxDrawdown) maxDrawdown = dd;
    series.push({
      date: String(row.settled_at || row.created_at || ""),
      cumulativeUnits: round2(cumulative),
    });
  }

  return {
    profitSeries: series,
    maxDrawdownUnits: round2(maxDrawdown),
  };
}

function round1(val: number): number {
  return Number.isFinite(val) ? Math.round(val * 10) / 10 : 0;
}

function round2(val: number): number {
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
}

export function getSriLankaDateParts(date = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const hourNum = Number.parseInt(get("hour"), 10);
  return {
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number.isFinite(hourNum) ? hourNum % 24 : 0,
    minute: Number.parseInt(get("minute"), 10) || 0,
  };
}

function emptyWindowStats(label: string): PerformanceWindowStats {
  return {
    label,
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
  };
}

function buildWindowStatsFromRow(
  label: string,
  postRow: Record<string, unknown> | null | undefined,
  pickRow: Record<string, unknown> | null | undefined,
  prefix: string
): PerformanceWindowStats {
  const posts = Math.max(0, Number(postRow?.[`${prefix}_total`] || 0) || 0);
  const wonPosts = Math.max(0, Number(postRow?.[`${prefix}_won`] || 0) || 0);
  const lostPosts = Math.max(0, Number(postRow?.[`${prefix}_lost`] || 0) || 0);
  const partialPosts = Math.max(0, Number(postRow?.[`${prefix}_partial`] || 0) || 0);

  const picks = Math.max(0, Number(pickRow?.[`${prefix}_picks`] || 0) || 0);
  const wonPicks = Math.max(0, Number(pickRow?.[`${prefix}_won_picks`] || 0) || 0);
  const lostPicks = Math.max(0, Number(pickRow?.[`${prefix}_lost_picks`] || 0) || 0);
  const voidPicks = Math.max(0, Number(pickRow?.[`${prefix}_void_picks`] || 0) || 0);
  const pendingPicks = Math.max(0, Number(pickRow?.[`${prefix}_pending_picks`] || 0) || 0);
  const netUnits = round2(Number(pickRow?.[`${prefix}_net_units`] || 0) || 0);
  const avgOdds = round2(Number(pickRow?.[`${prefix}_avg_odds`] || 0) || 0);

  const decisivePicks = wonPicks + lostPicks;
  const pickWinRatePct = decisivePicks > 0 ? round1((wonPicks / decisivePicks) * 100) : 0;
  const decisivePosts = wonPosts + lostPosts + partialPosts;
  const winRatePct = decisivePosts > 0
    ? round1((wonPosts / decisivePosts) * 100)
    : pickWinRatePct;
  const roiPct = decisivePicks > 0 ? round1((netUnits / decisivePicks) * 100) : 0;

  return {
    label,
    posts,
    wonPosts,
    lostPosts,
    partialPosts,
    picks,
    wonPicks,
    lostPicks,
    voidPicks,
    pendingPicks,
    winRatePct,
    pickWinRatePct,
    netUnits,
    roiPct,
    avgOdds,
  };
}

/**
 * Fetches Today, 7D, 30D, Calendar Month-to-Date, and All-Time window stats in a single pass
 * over tip_posts and tip_results.
 */
async function queryAllWindowStats(
  env: Partial<Env>,
  slDate: string
): Promise<{
  today: PerformanceWindowStats;
  days7: PerformanceWindowStats;
  days30: PerformanceWindowStats;
  monthToDate: PerformanceWindowStats;
  allTime: PerformanceWindowStats;
}> {
  const fallback = {
    today: emptyWindowStats("Today"),
    days7: emptyWindowStats("7D"),
    days30: emptyWindowStats("30D"),
    monthToDate: emptyWindowStats("Month"),
    allTime: emptyWindowStats("All Time"),
  };

  if (!env.DB || typeof env.DB.prepare !== "function") {
    return fallback;
  }

  const slMonthPrefix = slDate.slice(0, 7);

  try {
    const postTs = "COALESCE(settled_at, posted_at, created_at)";
    const pickTs = "COALESCE(settled_at, created_at)";
    const slDateExpr = (col: string) => `date(datetime(${col}, '+5 hours', '+30 minutes'))`;

    const postQuery = `
      SELECT
        SUM(CASE WHEN ${slDateExpr(postTs)} = ? THEN 1 ELSE 0 END) AS t_total,
        SUM(CASE WHEN ${slDateExpr(postTs)} = ? AND result = 'WON' THEN 1 ELSE 0 END) AS t_won,
        SUM(CASE WHEN ${slDateExpr(postTs)} = ? AND result = 'LOST' THEN 1 ELSE 0 END) AS t_lost,
        SUM(CASE WHEN ${slDateExpr(postTs)} = ? AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS t_partial,

        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS d7_total,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d7_won,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d7_lost,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS d7_partial,

        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') THEN 1 ELSE 0 END) AS d30_total,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d30_won,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d30_lost,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS d30_partial,

        SUM(CASE WHEN substr(${slDateExpr(postTs)}, 1, 7) = ? THEN 1 ELSE 0 END) AS mtd_total,
        SUM(CASE WHEN substr(${slDateExpr(postTs)}, 1, 7) = ? AND result = 'WON' THEN 1 ELSE 0 END) AS mtd_won,
        SUM(CASE WHEN substr(${slDateExpr(postTs)}, 1, 7) = ? AND result = 'LOST' THEN 1 ELSE 0 END) AS mtd_lost,
        SUM(CASE WHEN substr(${slDateExpr(postTs)}, 1, 7) = ? AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS mtd_partial,

        COUNT(*) AS all_total,
        SUM(CASE WHEN result = 'WON' THEN 1 ELSE 0 END) AS all_won,
        SUM(CASE WHEN result = 'LOST' THEN 1 ELSE 0 END) AS all_lost,
        SUM(CASE WHEN result = 'PARTIAL' THEN 1 ELSE 0 END) AS all_partial
      FROM tip_posts
      WHERE status = 'POSTED'
        AND result IN ('WON', 'LOST', 'PARTIAL', 'VOID')
        AND COALESCE(market, '') <> 'fallback'
    `;

    const netUnitExpr = `CASE WHEN result = 'WON' AND odds > 1 THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END`;

    const pickQuery = `
      SELECT
        SUM(CASE WHEN ${slDateExpr(pickTs)} = ? AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS t_picks,
        SUM(CASE WHEN ${slDateExpr(pickTs)} = ? AND result = 'WON' THEN 1 ELSE 0 END) AS t_won_picks,
        SUM(CASE WHEN ${slDateExpr(pickTs)} = ? AND result = 'LOST' THEN 1 ELSE 0 END) AS t_lost_picks,
        SUM(CASE WHEN ${slDateExpr(pickTs)} = ? AND result = 'VOID' THEN 1 ELSE 0 END) AS t_void_picks,
        SUM(CASE WHEN ${slDateExpr(pickTs)} = ? AND result = 'PENDING' THEN 1 ELSE 0 END) AS t_pending_picks,
        COALESCE(SUM(CASE WHEN ${slDateExpr(pickTs)} = ? THEN (${netUnitExpr}) ELSE 0 END), 0) AS t_net_units,
        AVG(CASE WHEN ${slDateExpr(pickTs)} = ? AND result IN ('WON', 'LOST') AND odds > 1 THEN odds END) AS t_avg_odds,

        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS d7_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d7_won_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d7_lost_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'VOID' THEN 1 ELSE 0 END) AS d7_void_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'PENDING' THEN 1 ELSE 0 END) AS d7_pending_picks,
        COALESCE(SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') THEN (${netUnitExpr}) ELSE 0 END), 0) AS d7_net_units,
        AVG(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result IN ('WON', 'LOST') AND odds > 1 THEN odds END) AS d7_avg_odds,

        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS d30_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d30_won_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d30_lost_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'VOID' THEN 1 ELSE 0 END) AS d30_void_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'PENDING' THEN 1 ELSE 0 END) AS d30_pending_picks,
        COALESCE(SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') THEN (${netUnitExpr}) ELSE 0 END), 0) AS d30_net_units,
        AVG(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result IN ('WON', 'LOST') AND odds > 1 THEN odds END) AS d30_avg_odds,

        SUM(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS mtd_picks,
        SUM(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? AND result = 'WON' THEN 1 ELSE 0 END) AS mtd_won_picks,
        SUM(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? AND result = 'LOST' THEN 1 ELSE 0 END) AS mtd_lost_picks,
        SUM(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? AND result = 'VOID' THEN 1 ELSE 0 END) AS mtd_void_picks,
        SUM(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? AND result = 'PENDING' THEN 1 ELSE 0 END) AS mtd_pending_picks,
        COALESCE(SUM(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? THEN (${netUnitExpr}) ELSE 0 END), 0) AS mtd_net_units,
        AVG(CASE WHEN substr(${slDateExpr(pickTs)}, 1, 7) = ? AND result IN ('WON', 'LOST') AND odds > 1 THEN odds END) AS mtd_avg_odds,

        SUM(CASE WHEN result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS all_picks,
        SUM(CASE WHEN result = 'WON' THEN 1 ELSE 0 END) AS all_won_picks,
        SUM(CASE WHEN result = 'LOST' THEN 1 ELSE 0 END) AS all_lost_picks,
        SUM(CASE WHEN result = 'VOID' THEN 1 ELSE 0 END) AS all_void_picks,
        SUM(CASE WHEN result = 'PENDING' THEN 1 ELSE 0 END) AS all_pending_picks,
        COALESCE(SUM(${netUnitExpr}), 0) AS all_net_units,
        AVG(CASE WHEN result IN ('WON', 'LOST') AND odds > 1 THEN odds END) AS all_avg_odds
      FROM tip_results
    `;

    const [postRow, pickRow] = await Promise.all([
      env.DB.prepare(postQuery).bind(
        slDate, slDate, slDate, slDate,
        slMonthPrefix, slMonthPrefix, slMonthPrefix, slMonthPrefix
      ).first<Record<string, unknown>>(),
      env.DB.prepare(pickQuery).bind(
        slDate, slDate, slDate, slDate, slDate, slDate, slDate,
        slMonthPrefix, slMonthPrefix, slMonthPrefix, slMonthPrefix, slMonthPrefix, slMonthPrefix, slMonthPrefix
      ).first<Record<string, unknown>>(),
    ]);

    const today = buildWindowStatsFromRow("Today", postRow, pickRow, "t");
    const days7 = buildWindowStatsFromRow("7D", postRow, pickRow, "d7");
    const days30 = buildWindowStatsFromRow("30D", postRow, pickRow, "d30");
    const hasMtd = pickRow && ("mtd_picks" in pickRow || "mtd_won_picks" in pickRow);
    const monthToDate = hasMtd
      ? buildWindowStatsFromRow("Month", postRow, pickRow, "mtd")
      : { ...days30, label: "Month" };
    const allTime = buildWindowStatsFromRow("All Time", postRow, pickRow, "all");

    return { today, days7, days30, monthToDate, allTime };
  } catch (err) {
    console.warn("[TipsPerformance] Consolidated window query failed:", err instanceof Error ? err.message : err);
    return fallback;
  }
}

export async function getDetailedPerformanceReport(
  env: Partial<Env>,
  options?: { todaySlDate?: string }
): Promise<DetailedPerformanceReport> {
  const generatedAt = new Date().toISOString();
  const slDate = options?.todaySlDate || getSriLankaDateParts().dateStr;

  const empty: DetailedPerformanceReport = {
    today: emptyWindowStats("Today"),
    days7: emptyWindowStats("7D"),
    days30: emptyWindowStats("30D"),
    monthToDate: emptyWindowStats("Month"),
    allTime: emptyWindowStats("All Time"),
    bySport: [],
    recentForm: [],
    profitSeries: [],
    maxDrawdownUnits: null,
    generatedAt,
  };

  if (!env.DB || typeof env.DB.prepare !== "function") {
    return empty;
  }

  const { today, days7, days30, monthToDate, allTime } = await queryAllWindowStats(env, slDate);

  let bySport: SportPerformanceItem[] = [];
  let recentForm: Array<"W" | "L" | "V"> = [];
  let profitSeries: ProfitChartPoint[] = [];
  let maxDrawdownUnits: number | null = null;

  try {
    const sportRows = (await env.DB.prepare(`
      SELECT
        sport_key,
        COALESCE(MAX(sport_title), sport_key) AS sport_title,
        COUNT(*) AS picks,
        SUM(CASE WHEN result = 'WON' THEN 1 ELSE 0 END) AS won_picks,
        SUM(CASE WHEN result = 'LOST' THEN 1 ELSE 0 END) AS lost_picks,
        SUM(CASE WHEN result = 'VOID' THEN 1 ELSE 0 END) AS void_picks,
        COALESCE(SUM(CASE WHEN result = 'WON' AND odds > 1 THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END), 0) AS net_units
      FROM tip_results
      WHERE result IN ('WON', 'LOST', 'VOID')
        AND COALESCE(settled_at, created_at) >= datetime('now', '-30 days')
      GROUP BY sport_key
      ORDER BY picks DESC, net_units DESC
      LIMIT 8
    `).all<Record<string, unknown>>()).results || [];

    bySport = sportRows
      .filter((r) => Boolean(r?.sport_key) && Number(r?.picks || 0) > 0)
      .map((r) => {
        const wonPicks = Math.max(0, Number(r.won_picks || 0) || 0);
        const lostPicks = Math.max(0, Number(r.lost_picks || 0) || 0);
        const voidPicks = Math.max(0, Number(r.void_picks || 0) || 0);
        const picks = Math.max(0, Number(r.picks || 0) || 0);
        const netUnits = round2(Number(r.net_units || 0) || 0);
        const decisive = wonPicks + lostPicks;
        return {
          sportKey: String(r.sport_key),
          sportTitle: String(r.sport_title || r.sport_key),
          picks,
          wonPicks,
          lostPicks,
          voidPicks,
          winRatePct: decisive > 0 ? round1((wonPicks / decisive) * 100) : 0,
          netUnits,
          roiPct: decisive > 0 ? round1((netUnits / decisive) * 100) : 0,
        };
      });
  } catch (err) {
    console.warn("[TipsPerformance] bySport query skipped:", err instanceof Error ? err.message : err);
  }

  try {
    const formRows = (await env.DB.prepare(`
      SELECT result FROM tip_results
      WHERE result IN ('WON', 'LOST', 'VOID')
      ORDER BY COALESCE(settled_at, created_at) DESC, id DESC
      LIMIT 10
    `).all<{ result?: string }>()).results || [];

    recentForm = formRows
      .map((r) => {
        const res = String(r?.result || "").toUpperCase();
        if (res === "WON") return "W";
        if (res === "LOST") return "L";
        if (res === "VOID") return "V";
        return null;
      })
      .filter((x): x is "W" | "L" | "V" => x !== null);
  } catch {}

  try {
    const chronoRows = (await env.DB.prepare(`
      SELECT result, odds, settled_at, created_at
      FROM tip_results
      WHERE result IN ('WON', 'LOST')
        AND COALESCE(settled_at, created_at) >= datetime('now', '-90 days')
      ORDER BY COALESCE(settled_at, created_at) ASC, id ASC
      LIMIT 250
    `).all<{ result?: string; odds?: number; settled_at?: string; created_at?: string }>()).results || [];

    const chrono = computeChronologicalProfitMetrics(chronoRows);
    profitSeries = chrono.profitSeries;
    maxDrawdownUnits = chrono.maxDrawdownUnits;
  } catch {}

  return {
    today,
    days7,
    days30,
    monthToDate,
    allTime,
    bySport,
    recentForm,
    profitSeries,
    maxDrawdownUnits,
    generatedAt,
  };
}

/**
 * Automated nightly Win Rate & ROI summary posted to the Telegram channel at ~23:37 SL time
 * (with 00:37 SL fallback if missed). Runs strictly from D1 data (0 API credits).
 */
export async function maybePostDailyPerformanceRecap(
  env: Partial<Env>,
  now = new Date()
): Promise<{ posted: boolean; reason?: string; date?: string }> {
  if (!env.DB || typeof env.DB.prepare !== "function") {
    return { posted: false, reason: "no_db" };
  }
  const chatId = resolvePublicChannelTarget(env);
  if (!env.BOT_TOKEN || !chatId) {
    return { posted: false, reason: "no_channel" };
  }

  const sl = getSriLankaDateParts(now);
  let targetSlDate: string | null = null;
  if (sl.hour === 23) {
    targetSlDate = sl.dateStr;
  } else if (sl.hour === 0) {
    targetSlDate = getSriLankaDateParts(new Date(now.getTime() - 2 * 3600_000)).dateStr;
  } else {
    return { posted: false, reason: "outside_window" };
  }

  const monthUtc = currentUtcMonth(now);
  try {
    await env.DB.prepare(
      `INSERT INTO odds_credit_guard_state (month_utc, total_budget) VALUES (?, ?) ON CONFLICT(month_utc) DO NOTHING`
    ).bind(monthUtc, MONTHLY_TOTAL_BUDGET).run();

    const claim = await env.DB.prepare(`
      UPDATE odds_credit_guard_state
      SET daily_recap_date = ?, updated_at = datetime('now')
      WHERE month_utc = ?
        AND (daily_recap_date IS NULL OR daily_recap_date != ?)
    `).bind(targetSlDate, monthUtc, targetSlDate).run();

    if ((claim.meta?.changes ?? 0) !== 1) {
      return { posted: false, reason: "already_sent", date: targetSlDate };
    }
  } catch (err) {
    return { posted: false, reason: err instanceof Error ? err.message : "claim_failed" };
  }

  const report = await getDetailedPerformanceReport(env, { todaySlDate: targetSlDate });
  if (report.today.picks === 0 && report.days7.picks === 0 && report.days30.picks === 0) {
    return { posted: false, reason: "no_settled_picks", date: targetSlDate };
  }

  const templateInput = {
    reportDate: targetSlDate,
    today: report.today,
    days7: report.days7,
    days30: report.days30,
    monthToDate: report.monthToDate,
    recentForm: report.recentForm,
    maxDrawdownUnits: report.maxDrawdownUnits ?? null,
  };

  try {
    try {
      const pngBytes = await renderPerformanceScorecardPng(report, targetSlDate);
      const photoCaption = renderPerformancePhotoCaption(templateInput);

      const form = new FormData();
      form.append("chat_id", String(chatId));
      form.append("photo", new Blob([pngBytes.buffer as ArrayBuffer], { type: "image/png" }), `scorecard-${targetSlDate}.png`);
      form.append("caption", photoCaption);
      form.append("parse_mode", "HTML");

      const photoResp = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendPhoto`, {
        method: "POST",
        body: form,
      });
      const photoData = (await photoResp.json().catch(() => ({ ok: false }))) as { ok?: boolean; description?: string };
      if (photoResp.ok && photoData?.ok) {
        return { posted: true, date: targetSlDate };
      }
      console.warn("[Tips Performance] sendPhoto failed, falling back to sendMessage:", photoData?.description);
    } catch (pngErr) {
      console.warn("[Tips Performance] PNG rendering/photo upload failed, falling back to sendMessage:", pngErr instanceof Error ? pngErr.message : pngErr);
    }

    const fallbackHtml = renderPerformanceFallbackText(templateInput);
    const sendRes = await sendTelegramHtmlMessage(env.BOT_TOKEN, chatId, fallbackHtml);
    if (!sendRes.ok) {
      await env.DB.prepare(
        `UPDATE odds_credit_guard_state SET daily_recap_date = NULL WHERE month_utc = ? AND daily_recap_date = ?`
      ).bind(monthUtc, targetSlDate).run().catch(() => {});
      return { posted: false, reason: sendRes.description || "send_failed", date: targetSlDate };
    }
    return { posted: true, date: targetSlDate };
  } catch (err) {
    await env.DB.prepare(
      `UPDATE odds_credit_guard_state SET daily_recap_date = NULL WHERE month_utc = ? AND daily_recap_date = ?`
    ).bind(monthUtc, targetSlDate).run().catch(() => {});
    return { posted: false, reason: err instanceof Error ? err.message : "send_failed", date: targetSlDate };
  }
}
