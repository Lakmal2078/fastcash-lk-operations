import {
  BRAND_SUBTITLE_INTELLIGENCE,
  DIVIDER_HEAVY,
  DIVIDER_LIGHT,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  escapeHtml,
  formatEvPct,
  formatIndexBadge,
  formatMarketLabel,
  formatOdds,
  formatPickStatusBadge,
  formatProbabilityPct,
  formatSelectionLabel,
  formatSriLankaDate,
  formatSriLankaDateTime,
  formatSriLankaKickoff,
  formatWinRate,
  renderBrandHeader,
  truncateHtmlSafe,
  truncatePlainText,
} from "./shared";

export interface SettlementPickDisplayItem {
  homeTeam: string;
  awayTeam: string;
  selection: string;
  market?: string | null;
  publishedOdds?: number | null;
  consensusProbability?: number | null;
  expectedValue?: number | null;
  commenceTime?: string | null;
  scoreHome?: string | null;
  scoreAway?: string | null;
  result: "PENDING" | "WON" | "LOST" | "VOID";
}

export interface TransparentResultsInput {
  picks: SettlementPickDisplayItem[];
  publishedDate?: Date | string | null;
  sessionSlot?: string | null;
  updatedAt?: Date | string | null;
}

function formatVerifiedScore(pick: SettlementPickDisplayItem): string {
  const hasHome = pick.scoreHome !== null && pick.scoreHome !== undefined && String(pick.scoreHome).trim() !== "";
  const hasAway = pick.scoreAway !== null && pick.scoreAway !== undefined && String(pick.scoreAway).trim() !== "";
  if (hasHome && hasAway) {
    return `${String(pick.scoreHome).trim()} - ${String(pick.scoreAway).trim()}`;
  }
  if (pick.result === "VOID") return "Void / No official score";
  if (pick.result === "PENDING") return "Awaiting verification";
  return "Unavailable";
}

export function renderTransparentResultsUpdate(input: TransparentResultsInput): string {
  const picks = input.picks || [];
  const won = picks.filter((p) => p.result === "WON").length;
  const lost = picks.filter((p) => p.result === "LOST").length;
  const voidCount = picks.filter((p) => p.result === "VOID").length;
  const pending = picks.filter((p) => p.result === "PENDING").length;
  const decisive = won + lost;

  const dateLabel = input.publishedDate ? formatSriLankaDate(input.publishedDate) : "N/A";
  const sessionLabel = input.sessionSlot
    ? `${String(input.sessionSlot).trim().replace(/\s*SL$/i, "")} SL`
    : "Scheduled Session";
  const updatedLabel = formatSriLankaDateTime(input.updatedAt ?? new Date());

  const titleLine =
    pending > 0
      ? "📋 <b>DAILY PICKS — LIVE RESULTS</b>"
      : "📋 <b>DAILY PICKS — RESULTS</b>";

  const statusLine =
    pending > 0
      ? `⏳ <i>Session in progress (${pending} unsettled)</i>`
      : "🏁 <i>All selections settled</i>";

  const header = [
    renderBrandHeader(BRAND_SUBTITLE_INTELLIGENCE),
    "",
    titleLine,
    statusLine,
    "",
    `📅 ${escapeHtml(dateLabel)}`,
    `⏰ ${escapeHtml(sessionLabel)}`,
    "",
    `✅ Won: <b>${won}</b>`,
    `❌ Lost: <b>${lost}</b>`,
    `⚪ Void: <b>${voidCount}</b>`,
    `⏳ Pending: <b>${pending}</b>`,
    "",
    DIVIDER_HEAVY,
  ].join("\n");

  const blocks = picks.map((pick, idx) => {
    const num = formatIndexBadge(idx);
    const home = escapeHtml(truncatePlainText(pick.homeTeam || "TBD", 80));
    const away = escapeHtml(truncatePlainText(pick.awayTeam || "TBD", 80));
    const selection = formatSelectionLabel(pick.selection, pick.market);
    const market = pick.market ? formatMarketLabel(pick.market) : null;
    const oddsStr = formatOdds(pick.publishedOdds);
    const scoreStr = formatVerifiedScore(pick);
    const resultBadge = formatPickStatusBadge(pick.result);

    const lines = [
      `<b>${num}</b> · <b>${home}</b> vs <b>${away}</b>`,
    ];

    if (pick.commenceTime) {
      const kickoff = formatSriLankaKickoff(pick.commenceTime);
      if (kickoff !== "TBD") {
        lines.push(`🕒 ${escapeHtml(kickoff)} SL`);
      }
    }

    lines.push("");
    lines.push(
      market
        ? `🎯 Pick: <b>${escapeHtml(selection)}</b> · ${escapeHtml(market)}`
        : `🎯 Pick: <b>${escapeHtml(selection)}</b>`
    );
    lines.push(`💹 Published Odds: <b>${escapeHtml(oddsStr)}</b>`);

    if (typeof pick.consensusProbability === "number" && Number.isFinite(pick.consensusProbability) && pick.consensusProbability > 0) {
      lines.push(`📊 Consensus: <b>${escapeHtml(formatProbabilityPct(pick.consensusProbability))}</b>`);
    }

    const derivedEv =
      typeof pick.expectedValue === "number" && Number.isFinite(pick.expectedValue)
        ? pick.expectedValue
        : typeof pick.consensusProbability === "number" &&
          typeof pick.publishedOdds === "number" &&
          Number.isFinite(pick.consensusProbability) &&
          Number.isFinite(pick.publishedOdds) &&
          pick.consensusProbability > 0 &&
          pick.publishedOdds > 1
        ? pick.consensusProbability * pick.publishedOdds - 1
        : null;

    if (derivedEv !== null) {
      lines.push(`📈 Estimated EV: <b>${escapeHtml(formatEvPct(derivedEv))}</b>`);
    }

    lines.push(`🥅 Score: <b>${escapeHtml(scoreStr)}</b>`);
    lines.push(`📋 Result: <b>${resultBadge}</b>`);

    return lines.join("\n");
  });

  const winRateLine =
    decisive > 0
      ? `📊 Settled Win Rate: <b>${escapeHtml(formatWinRate(won, lost))}</b> (${won}/${decisive})`
      : "📊 Settled Win Rate: <b>N/A</b> (0 decisive settled)";

  const footer = [
    DIVIDER_HEAVY,
    "",
    winRateLine,
    `🕒 Last Updated: ${escapeHtml(updatedLabel)}`,
    "",
    "⚠️ Past performance does not guarantee future results.",
  ].join("\n");

  const body = blocks.length > 0 ? blocks.join(`\n\n${DIVIDER_LIGHT}\n\n`) : "<i>No selections recorded for this session.</i>";
  return truncateHtmlSafe([header, body, footer].join("\n\n"), TELEGRAM_MAX_MESSAGE_LENGTH);
}
