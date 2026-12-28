import {
  BRAND_SUBTITLE_ODDS,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  calculateFairOdds,
  escapeHtml,
  formatEvPct,
  formatMarketLabel,
  formatOdds,
  formatProbabilityPct,
  formatSelectionLabel,
  formatSriLankaDateTime,
  formatSriLankaKickoff,
  isValidPublicHttpUrl,
  renderBrandHeader,
  resolveSportInfo,
  truncateHtmlSafe,
  truncatePlainText,
  type TelegramInlineButton,
  type TelegramInlineKeyboard,
} from "./shared";

export interface MarketValueAlertInput {
  sportKey: string;
  sportTitle?: string | null;
  homeTeam: string;
  awayTeam: string;
  commenceTime?: string | null;
  market?: string | null;
  selection: string;
  bestOdds: number;
  bestBookmaker: string;
  consensusProbability: number;
  expectedValue: number;
  bookmakerCount: number;
  observedAt?: Date | string | null;
  hasAffiliateLink?: boolean;
}

export function renderMarketValueAlert(input: MarketValueAlertInput): string {
  const sport = resolveSportInfo(input.sportKey, input.sportTitle);
  const sportHeader = sport.league && sport.league.toLowerCase() !== sport.sportName.toLowerCase()
    ? `${sport.emoji} ${escapeHtml(sport.sportName)} · ${escapeHtml(sport.league)}`
    : `${sport.emoji} ${escapeHtml(sport.league || sport.sportName)}`;

  const home = escapeHtml(truncatePlainText(input.homeTeam || "TBD", 80));
  const away = escapeHtml(truncatePlainText(input.awayTeam || "TBD", 80));
  const market = formatMarketLabel(input.market || "h2h");
  const selection = formatSelectionLabel(input.selection, input.market || "h2h");
  const bestOdds = formatOdds(input.bestOdds);
  const fairOddsVal = calculateFairOdds(input.consensusProbability);
  const fairOdds = formatOdds(fairOddsVal);
  const consensus = formatProbabilityPct(input.consensusProbability);
  const ev = formatEvPct(input.expectedValue);
  const bookmaker = escapeHtml(truncatePlainText(input.bestBookmaker || "Market Best", 48));
  const booksCount = Math.max(0, Math.floor(Number(input.bookmakerCount) || 0));
  const observedAt = formatSriLankaDateTime(input.observedAt ?? new Date());
  const kickoff = formatSriLankaKickoff(input.commenceTime);

  const lines = [
    renderBrandHeader(BRAND_SUBTITLE_ODDS),
    "",
    "💎 <b>MARKET VALUE ALERT</b>",
    "",
    sportHeader,
    "",
    `<b>${home}</b> vs <b>${away}</b>`,
    ...(kickoff !== "TBD" ? [`🕒 Kickoff: ${escapeHtml(kickoff)} SL`] : []),
    "",
    `🎯 Market: <b>${escapeHtml(market)}</b>`,
    `📌 Selection: <b>${escapeHtml(selection)}</b>`,
    "",
    `💹 Best Odds: <b>${escapeHtml(bestOdds)}</b>`,
    `⚖️ Estimated Fair Odds: <b>${escapeHtml(fairOdds)}</b>`,
    `📊 Market Consensus: <b>${escapeHtml(consensus)}</b>`,
    `📈 Estimated EV: <b>${escapeHtml(ev)}</b>`,
    `🏪 Bookmaker: <b>${bookmaker}</b>`,
    `🌐 Sources: ${booksCount > 0 ? `${booksCount} bookmakers` : "N/A"}`,
    "",
    `🕒 Observed At: ${escapeHtml(observedAt)}`,
  ];

  if (input.hasAffiliateLink && !/1xbet/i.test(input.bestBookmaker || "")) {
    lines.push("🔗 <i>Best market odds shown above; partner link below may offer different odds (Affiliate).</i>");
  } else if (input.hasAffiliateLink) {
    lines.push("🔗 <i>Partner link below is an affiliate link.</i>");
  }

  lines.push(
    "",
    "⚠️ 18+ | Odds may change.",
    "Estimated market value is not guaranteed profit."
  );

  return truncateHtmlSafe(lines.join("\n"), TELEGRAM_MAX_MESSAGE_LENGTH);
}

export function buildValueAlertKeyboard(options: {
  affiliateUrl?: string;
  channelUrl?: string;
  bestBookmaker?: string;
}): TelegramInlineKeyboard {
  const rows: TelegramInlineButton[][] = [];

  if (isValidPublicHttpUrl(options.affiliateUrl)) {
    const isSameBookmaker = /1xbet/i.test(options.bestBookmaker || "");
    const label = isSameBookmaker
      ? "⚡ Open 1xBet (Affiliate)"
      : "⚡ Check 1xBet Odds (Affiliate)";
    rows.push([{ text: label, url: options.affiliateUrl }]);
  } else if (isValidPublicHttpUrl(options.channelUrl)) {
    rows.push([{ text: "📣 Official Channel", url: options.channelUrl }]);
  }

  return { inline_keyboard: rows };
}
