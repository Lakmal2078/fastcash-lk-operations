import type { Env } from "./types";
import { MONTHLY_TOTAL_BUDGET, currentUtcMonth } from "./oddsCreditManager";
import { renderPerformanceScorecardPng } from "./scorecardPng";
import { escapeMarkdown } from "./utils";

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

export interface DetailedPerformanceReport {
  today: PerformanceWindowStats;
  days7: PerformanceWindowStats;
  days30: PerformanceWindowStats;
  allTime: PerformanceWindowStats;
  bySport: SportPerformanceItem[];
  recentForm: Array<"W" | "L" | "V">;
  generatedAt: string;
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
 * Fetches Today, 7D, 30D, and All-Time window stats in a single pass over tip_posts
 * and a single pass over tip_results (cutting D1 row reads by 75% vs 4 separate queries).
 */
async function queryAllWindowStats(
  env: Partial<Env>,
  slDate: string
): Promise<{
  today: PerformanceWindowStats;
  days7: PerformanceWindowStats;
  days30: PerformanceWindowStats;
  allTime: PerformanceWindowStats;
}> {
  const fallback = {
    today: emptyWindowStats("Today"),
    days7: emptyWindowStats("7D"),
    days30: emptyWindowStats("30D"),
    allTime: emptyWindowStats("All Time"),
  };

  if (!env.DB || typeof env.DB.prepare !== "function") {
    return fallback;
  }

  try {
    const postTs = "COALESCE(settled_at, posted_at, created_at)";
    const pickTs = "COALESCE(settled_at, created_at)";

    const postQuery = `
      SELECT
        SUM(CASE WHEN date(datetime(${postTs}, '+5 hours', '+30 minutes')) = ? THEN 1 ELSE 0 END) AS t_total,
        SUM(CASE WHEN date(datetime(${postTs}, '+5 hours', '+30 minutes')) = ? AND result = 'WON' THEN 1 ELSE 0 END) AS t_won,
        SUM(CASE WHEN date(datetime(${postTs}, '+5 hours', '+30 minutes')) = ? AND result = 'LOST' THEN 1 ELSE 0 END) AS t_lost,
        SUM(CASE WHEN date(datetime(${postTs}, '+5 hours', '+30 minutes')) = ? AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS t_partial,

        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS d7_total,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d7_won,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d7_lost,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-7 days') AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS d7_partial,

        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') THEN 1 ELSE 0 END) AS d30_total,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d30_won,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d30_lost,
        SUM(CASE WHEN ${postTs} >= datetime('now', '-30 days') AND result = 'PARTIAL' THEN 1 ELSE 0 END) AS d30_partial,

        COUNT(*) AS all_total,
        SUM(CASE WHEN result = 'WON' THEN 1 ELSE 0 END) AS all_won,
        SUM(CASE WHEN result = 'LOST' THEN 1 ELSE 0 END) AS all_lost,
        SUM(CASE WHEN result = 'PARTIAL' THEN 1 ELSE 0 END) AS all_partial
      FROM tip_posts
      WHERE status = 'POSTED'
        AND result IN ('WON', 'LOST', 'PARTIAL', 'VOID')
        AND COALESCE(market, '') <> 'fallback'
    `;

    const pickQuery = `
      SELECT
        SUM(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS t_picks,
        SUM(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? AND result = 'WON' THEN 1 ELSE 0 END) AS t_won_picks,
        SUM(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? AND result = 'LOST' THEN 1 ELSE 0 END) AS t_lost_picks,
        SUM(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? AND result = 'VOID' THEN 1 ELSE 0 END) AS t_void_picks,
        SUM(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? AND result = 'PENDING' THEN 1 ELSE 0 END) AS t_pending_picks,
        COALESCE(SUM(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? THEN (CASE WHEN result = 'WON' THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END) ELSE 0 END), 0) AS t_net_units,
        AVG(CASE WHEN date(datetime(${pickTs}, '+5 hours', '+30 minutes')) = ? AND result IN ('WON', 'LOST') AND odds > 0 THEN odds END) AS t_avg_odds,

        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS d7_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d7_won_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d7_lost_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'VOID' THEN 1 ELSE 0 END) AS d7_void_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result = 'PENDING' THEN 1 ELSE 0 END) AS d7_pending_picks,
        COALESCE(SUM(CASE WHEN ${pickTs} >= datetime('now', '-7 days') THEN (CASE WHEN result = 'WON' THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END) ELSE 0 END), 0) AS d7_net_units,
        AVG(CASE WHEN ${pickTs} >= datetime('now', '-7 days') AND result IN ('WON', 'LOST') AND odds > 0 THEN odds END) AS d7_avg_odds,

        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS d30_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'WON' THEN 1 ELSE 0 END) AS d30_won_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'LOST' THEN 1 ELSE 0 END) AS d30_lost_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'VOID' THEN 1 ELSE 0 END) AS d30_void_picks,
        SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result = 'PENDING' THEN 1 ELSE 0 END) AS d30_pending_picks,
        COALESCE(SUM(CASE WHEN ${pickTs} >= datetime('now', '-30 days') THEN (CASE WHEN result = 'WON' THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END) ELSE 0 END), 0) AS d30_net_units,
        AVG(CASE WHEN ${pickTs} >= datetime('now', '-30 days') AND result IN ('WON', 'LOST') AND odds > 0 THEN odds END) AS d30_avg_odds,

        SUM(CASE WHEN result IN ('WON', 'LOST', 'VOID') THEN 1 ELSE 0 END) AS all_picks,
        SUM(CASE WHEN result = 'WON' THEN 1 ELSE 0 END) AS all_won_picks,
        SUM(CASE WHEN result = 'LOST' THEN 1 ELSE 0 END) AS all_lost_picks,
        SUM(CASE WHEN result = 'VOID' THEN 1 ELSE 0 END) AS all_void_picks,
        SUM(CASE WHEN result = 'PENDING' THEN 1 ELSE 0 END) AS all_pending_picks,
        COALESCE(SUM(CASE WHEN result = 'WON' THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END), 0) AS all_net_units,
        AVG(CASE WHEN result IN ('WON', 'LOST') AND odds > 0 THEN odds END) AS all_avg_odds
      FROM tip_results
    `;

    const [postRow, pickRow] = await Promise.all([
      env.DB.prepare(postQuery).bind(slDate, slDate, slDate, slDate).first<Record<string, unknown>>(),
      env.DB.prepare(pickQuery).bind(slDate, slDate, slDate, slDate, slDate, slDate, slDate).first<Record<string, unknown>>(),
    ]);

    return {
      today: buildWindowStatsFromRow("Today", postRow, pickRow, "t"),
      days7: buildWindowStatsFromRow("7D", postRow, pickRow, "d7"),
      days30: buildWindowStatsFromRow("30D", postRow, pickRow, "d30"),
      allTime: buildWindowStatsFromRow("All Time", postRow, pickRow, "all"),
    };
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
    allTime: emptyWindowStats("All Time"),
    bySport: [],
    recentForm: [],
    generatedAt,
  };

  if (!env.DB || typeof env.DB.prepare !== "function") {
    return empty;
  }

  const { today, days7, days30, allTime } = await queryAllWindowStats(env, slDate);

  let bySport: SportPerformanceItem[] = [];
  let recentForm: Array<"W" | "L" | "V"> = [];

  try {
    const sportRows = (await env.DB.prepare(`
      SELECT
        sport_key,
        COALESCE(MAX(sport_title), sport_key) AS sport_title,
        COUNT(*) AS picks,
        SUM(CASE WHEN result = 'WON' THEN 1 ELSE 0 END) AS won_picks,
        SUM(CASE WHEN result = 'LOST' THEN 1 ELSE 0 END) AS lost_picks,
        SUM(CASE WHEN result = 'VOID' THEN 1 ELSE 0 END) AS void_picks,
        COALESCE(SUM(CASE WHEN result = 'WON' THEN odds - 1 WHEN result = 'LOST' THEN -1 ELSE 0 END), 0) AS net_units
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

  return {
    today,
    days7,
    days30,
    allTime,
    bySport,
    recentForm,
    generatedAt,
  };
}

function resolveChannelTarget(env: Partial<Env>): string {
  const raw = (env.TIPS_CHANNEL_ID || env.CHANNEL_USERNAME || "").trim();
  if (!raw) return "";
  return raw.startsWith("@") ? raw : raw.replace(/^id:\s*/i, "").trim();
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
  const chatId = resolveChannelTarget(env);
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
  if (report.today.picks === 0 && report.days7.picks === 0) {
    return { posted: false, reason: "no_settled_picks", date: targetSlDate };
  }

  const formatSignedUnits = (u: number) => `${u >= 0 ? "+" : ""}${u.toFixed(2)}u`;
  const formatSignedPct = (p: number) => `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`;

  const lines = [
    "📊 *DAILY & MONTHLY PERFORMANCE REPORT* 🏆",
    `📅 *දිනය (Date):* \`${escapeMarkdown(targetSlDate)}\` (Sri Lanka)`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━",
  ];

  if (report.today.picks > 0) {
    lines.push(
      `📌 *අද දින සාරාංශය (Today's Picks):*`,
      `✅ Won: *${report.today.wonPicks}* · ❌ Lost: *${report.today.lostPicks}* · ⚪ Void: *${report.today.voidPicks}*`,
      `🎯 Pick Win Rate: *${report.today.pickWinRatePct.toFixed(1)}%* · 💰 Net: *${formatSignedUnits(report.today.netUnits)}* (${formatSignedPct(report.today.roiPct)} ROI)`
    );
  } else {
    lines.push("📌 *අද දින සාරාංශය (Today):* තවමත් තීරණය කළ picks නොමැත (Pending / No results).");
  }

  lines.push(
    "",
    `📈 *පසුගිය දින 7 (7-Day Rolling):*`,
    `• Picks: *${report.days7.wonPicks}W / ${report.days7.lostPicks}L* (${report.days7.voidPicks}V) · Win Rate: *${report.days7.pickWinRatePct.toFixed(1)}%*`,
    `• Net Profit: *${formatSignedUnits(report.days7.netUnits)}* · ROI: *${formatSignedPct(report.days7.roiPct)}*`,
    "",
    `🗓️ *මාසික සාරාංශය (30-Day Tracker):*`,
    `• Picks: *${report.days30.wonPicks}W / ${report.days30.lostPicks}L* (${report.days30.voidPicks}V) · Win Rate: *${report.days30.pickWinRatePct.toFixed(1)}%*`,
    `• Net Profit: *${formatSignedUnits(report.days30.netUnits)}* · ROI: *${formatSignedPct(report.days30.roiPct)}*`
  );

  if (report.recentForm.length > 0) {
    const formIcons = report.recentForm.slice(0, 8).map((f) => (f === "W" ? "✅" : f === "L" ? "❌" : "⚪")).join(" ");
    lines.push("", `🔥 *Recent Form:* ${formIcons}`);
  }

  lines.push(
    "━━━━━━━━━━━━━━━━━━━━━━━━━",
    "ℹ️ _1u flat-stake simulation per pick. Past performance is not a guarantee of future results._",
    "⚠️ _18+ පමණි. වගකීමෙන් යුතුව ක්‍රීඩා කරන්න._"
  );

  try {
    const pngBytes = await renderPerformanceScorecardPng(report, targetSlDate);
    const shortCaption = [
      `📊 *DAILY & MONTHLY PERFORMANCE REPORT* 🏆`,
      `📅 \`${escapeMarkdown(targetSlDate)}\` (Sri Lanka)`,
      `🗓️ *30-Day:* ${report.days30.wonPicks}W / ${report.days30.lostPicks}L · *${report.days30.pickWinRatePct.toFixed(1)}%* (${formatSignedPct(report.days30.roiPct)} ROI)`,
      `⚠️ _18+ පමණි. වගකීමෙන් යුතුව ක්‍රීඩා කරන්න._`,
    ].join("\n");

    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("photo", new Blob([pngBytes.buffer as ArrayBuffer], { type: "image/png" }), `scorecard-${targetSlDate}.png`);
    form.append("caption", shortCaption);
    form.append("parse_mode", "Markdown");

    const photoResp = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendPhoto`, {
      method: "POST",
      body: form,
    });
    const photoData = (await photoResp.json()) as { ok?: boolean; description?: string };
    if (photoResp.ok && photoData?.ok) {
      return { posted: true, date: targetSlDate };
    }
    console.warn("[Tips Performance] sendPhoto failed, falling back to sendMessage:", photoData?.description);

    const resp = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join("\n"),
        parse_mode: "Markdown",
        disable_web_page_preview: true,
      }),
    });
    const data = (await resp.json()) as { ok?: boolean; description?: string };
    if (!resp.ok || !data?.ok) {
      await env.DB.prepare(
        `UPDATE odds_credit_guard_state SET daily_recap_date = NULL WHERE month_utc = ? AND daily_recap_date = ?`
      ).bind(monthUtc, targetSlDate).run().catch(() => {});
      return { posted: false, reason: data?.description || `HTTP ${resp.status}`, date: targetSlDate };
    }
    return { posted: true, date: targetSlDate };
  } catch (err) {
    await env.DB.prepare(
      `UPDATE odds_credit_guard_state SET daily_recap_date = NULL WHERE month_utc = ? AND daily_recap_date = ?`
    ).bind(monthUtc, targetSlDate).run().catch(() => {});
    return { posted: false, reason: err instanceof Error ? err.message : "send_failed", date: targetSlDate };
  }
}
