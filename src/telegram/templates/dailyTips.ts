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
  formatProbabilityPct,
  formatSelectionLabel,
  formatSriLankaDate,
  formatSriLankaKickoff,
  formatSriLankaTime,
  isValidPublicHttpUrl,
  renderBrandHeader,
  resolveSportInfo,
  truncateHtmlSafe,
  truncatePlainText,
  type TelegramInlineButton,
  type TelegramInlineKeyboard,
} from "./shared";

export interface DailyMatchPickItem {
  eventId: string;
  sportKey: string;
  sportTitle?: string;
  homeTeam: string;
  awayTeam: string;
  commenceTime?: string;
  market: string;
  selection: string;
  bestOdds?: number | null;
  consensusProbability?: number | null;
  expectedValue?: number | null;
  bookmakerCount?: number | null;
  emoji?: string;
}

export interface DailyMatchPicksInput {
  picks: DailyMatchPickItem[];
  slot: string;
  date?: Date | string;
  recordedAt?: Date | string;
  joinUrl?: string;
  hasAffiliateButtons?: boolean;
}

export function renderDailyMatchPicks(input: DailyMatchPicksInput): string {
  const now = new Date();
  const dateLabel = formatSriLankaDate(input.date ?? now);
  const recordedTime = formatSriLankaTime(input.recordedAt ?? now);
  const slotLabel = String(input.slot || "").trim() || formatSriLankaTime(now).replace(/\s*SL$/, "");
  const count = input.picks.length;
  const countLabel = count === 1 ? "1 Qualified Pick" : `${count} Qualified Picks`;

  const header = [
    renderBrandHeader(BRAND_SUBTITLE_INTELLIGENCE),
    "",
    "🎯 <b>DAILY MATCH PICKS</b>",
    "",
    `📅 ${escapeHtml(dateLabel)} · ${escapeHtml(slotLabel)} SL 🇱🇰`,
    `<b>${escapeHtml(countLabel)}</b>`,
    DIVIDER_HEAVY,
  ].join("\n");

  const blocks = input.picks.map((pick, idx) => {
    const num = formatIndexBadge(idx);
    const sport = resolveSportInfo(pick.sportKey, pick.sportTitle, pick.emoji);
    const sportHeader = sport.league && sport.league.toLowerCase() !== sport.sportName.toLowerCase()
      ? `${sport.emoji} ${escapeHtml(sport.sportName)} | ${escapeHtml(sport.league)}`
      : `${sport.emoji} ${escapeHtml(sport.league || sport.sportName)}`;

    const home = escapeHtml(truncatePlainText(pick.homeTeam || "TBD", 80));
    const away = escapeHtml(truncatePlainText(pick.awayTeam || "TBD", 80));
    const kickoff = formatSriLankaKickoff(pick.commenceTime);
    const market = formatMarketLabel(pick.market);
    const selection = formatSelectionLabel(pick.selection, pick.market);
    const odds = formatOdds(pick.bestOdds);
    const consensus = formatProbabilityPct(pick.consensusProbability);
    const ev = formatEvPct(
      typeof pick.expectedValue === "number" && Number.isFinite(pick.expectedValue)
        ? pick.expectedValue
        : typeof pick.consensusProbability === "number" &&
          typeof pick.bestOdds === "number" &&
          Number.isFinite(pick.consensusProbability) &&
          Number.isFinite(pick.bestOdds)
        ? pick.consensusProbability * pick.bestOdds - 1
        : null
    );
    const books =
      typeof pick.bookmakerCount === "number" && Number.isFinite(pick.bookmakerCount) && pick.bookmakerCount > 0
        ? `${Math.floor(pick.bookmakerCount)} bookmakers`
        : "N/A";

    return [
      `<b>${num}</b> · ${sportHeader}`,
      "",
      `<b>${home}</b> vs <b>${away}</b>`,
      `🕒 ${escapeHtml(kickoff)} · Sri Lanka`,
      "",
      `🎯 Market: <b>${escapeHtml(market)}</b>`,
      `📌 Selection: <b>${escapeHtml(selection)}</b>`,
      `💹 Best Odds: <b>${escapeHtml(odds)}</b>`,
      `📊 Consensus: <b>${escapeHtml(consensus)}</b>`,
      `📈 Estimated EV: <b>${escapeHtml(ev)}</b>`,
      `🏪 Sources: ${escapeHtml(books)}`,
    ].join("\n");
  });

  const footerLines = [
    DIVIDER_HEAVY,
    `📊 Odds recorded at ${escapeHtml(recordedTime)}.`,
  ];

  if (input.hasAffiliateButtons) {
    footerLines.push("🔗 <i>Match links below are partner affiliate links.</i>");
  }

  footerLines.push(
    "⚠️ 18+ | ප්‍රතිඵල සහතික නොවේ.",
    "වගකීමෙන් කටයුතු කරන්න."
  );

  if (isValidPublicHttpUrl(input.joinUrl)) {
    footerLines.push("", `📣 <a href="${escapeHtml(input.joinUrl)}">FAST X CASH Official Channel</a>`);
  }

  const full = [header, blocks.join(`\n\n${DIVIDER_LIGHT}\n\n`), footerLines.join("\n")].join("\n\n");
  return truncateHtmlSafe(full, TELEGRAM_MAX_MESSAGE_LENGTH);
}

export interface DailyPicksKeyboardOptions {
  matchButtons: Array<{ label: string; url: string }>;
  accumulatorButton?: { label: string; url: string } | null;
  performanceUrl?: string;
  channelUrl?: string;
}

export function buildDailyPicksKeyboard(options: DailyPicksKeyboardOptions): TelegramInlineKeyboard {
  const rows: TelegramInlineButton[][] = [];

  for (const btn of options.matchButtons) {
    if (isValidPublicHttpUrl(btn.url) && btn.label.trim()) {
      rows.push([{ text: truncatePlainText(btn.label, 58), url: btn.url }]);
    }
  }

  if (options.accumulatorButton && isValidPublicHttpUrl(options.accumulatorButton.url)) {
    rows.push([{ text: truncatePlainText(options.accumulatorButton.label, 58), url: options.accumulatorButton.url }]);
  }

  const navRow: TelegramInlineButton[] = [];
  if (isValidPublicHttpUrl(options.performanceUrl)) {
    navRow.push({ text: "📊 Performance History", url: options.performanceUrl });
  }
  if (isValidPublicHttpUrl(options.channelUrl)) {
    navRow.push({ text: "📣 Official Channel", url: options.channelUrl });
  }
  if (navRow.length > 0) {
    rows.push(navRow);
  }

  return { inline_keyboard: rows };
}
