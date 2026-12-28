import {
  BRAND_SUBTITLE_LIVE,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  escapeHtml,
  formatMatchStatusBadge,
  formatSriLankaDateTime,
  renderBrandHeader,
  resolveSportInfo,
  truncateHtmlSafe,
  truncatePlainText,
} from "./shared";

export interface LiveMatchCentreInput {
  sportKey: string;
  sportTitle?: string | null;
  homeTeam: string;
  awayTeam: string;
  scoreHome?: string | number | null;
  scoreAway?: string | number | null;
  completed?: boolean;
  statusText?: string | null;
  checkedAt?: Date | string | null;
}

function hasScoreValue(val: string | number | null | undefined): boolean {
  if (val === null || val === undefined) return false;
  return String(val).trim() !== "";
}

export function renderLiveMatchCentre(input: LiveMatchCentreInput): string {
  const statusBadge = formatMatchStatusBadge(input.statusText, Boolean(input.completed));
  const sport = resolveSportInfo(input.sportKey, input.sportTitle);
  const sportHeader = sport.league && sport.league.toLowerCase() !== sport.sportName.toLowerCase()
    ? `${sport.emoji} ${escapeHtml(sport.sportName)} · ${escapeHtml(sport.league)}`
    : `${sport.emoji} ${escapeHtml(sport.league || sport.sportName)}`;

  const home = escapeHtml(truncatePlainText(input.homeTeam || "TBD", 80));
  const away = escapeHtml(truncatePlainText(input.awayTeam || "TBD", 80));
  const checkedAt = formatSriLankaDateTime(input.checkedAt ?? new Date());

  const homePresent = hasScoreValue(input.scoreHome);
  const awayPresent = hasScoreValue(input.scoreAway);
  const scoreDisplay =
    homePresent && awayPresent
      ? `<code>        ${escapeHtml(String(input.scoreHome).trim())} : ${escapeHtml(String(input.scoreAway).trim())}</code>`
      : "<i>Score unavailable</i>";

  const lines = [
    renderBrandHeader(BRAND_SUBTITLE_LIVE),
    "",
    `<b>${statusBadge}</b>`,
    "",
    sportHeader,
    "",
    `<b>${home}</b>`,
    "",
    scoreDisplay,
    "",
    `<b>${away}</b>`,
    "",
    `🕒 Last Checked: ${escapeHtml(checkedAt)}`,
    "",
    "ℹ️ <i>Scores updated hourly; not real-time.</i>",
  ];

  return truncateHtmlSafe(lines.join("\n"), TELEGRAM_MAX_MESSAGE_LENGTH);
}

/**
 * Computes a deterministic short signature for live score content to skip no-op edits.
 * Deliberately excludes `checkedAt` so unchanged scores/statuses do not trigger redundant edits.
 */
export function computeLiveScoreContentKey(input: Omit<LiveMatchCentreInput, "checkedAt">): string {
  const statusBadge = formatMatchStatusBadge(input.statusText, Boolean(input.completed));
  const h = hasScoreValue(input.scoreHome) ? String(input.scoreHome).trim() : "__NULL__";
  const a = hasScoreValue(input.scoreAway) ? String(input.scoreAway).trim() : "__NULL__";
  return `${statusBadge}|${h}:${a}`;
}
