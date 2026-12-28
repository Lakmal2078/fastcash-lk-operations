import {
  BRAND_NAME,
  BRAND_SUBTITLE_INTELLIGENCE,
  DIVIDER_HEAVY,
  TELEGRAM_MAX_CAPTION_LENGTH,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  escapeHtml,
  formatSignedPct,
  formatSignedUnits,
  formatSriLankaDate,
  formatWinRate,
  renderBrandHeader,
  truncateHtmlSafe,
} from "./shared";

export interface PerformancePeriodSummary {
  wonPicks: number;
  lostPicks: number;
  voidPicks: number;
  pendingPicks: number;
  pickWinRatePct: number;
  netUnits: number;
  roiPct: number;
}

export interface PerformanceTemplateInput {
  reportDate: string;
  today: PerformancePeriodSummary;
  days7: PerformancePeriodSummary;
  days30: PerformancePeriodSummary;
  monthToDate?: PerformancePeriodSummary;
  recentForm: Array<"W" | "L" | "V">;
  maxDrawdownUnits?: number | null;
}

function formatRecordWlVp(s: PerformancePeriodSummary): string {
  return `${s.wonPicks}W / ${s.lostPicks}L / ${s.voidPicks}V / ${s.pendingPicks}P`;
}

function formatDecisiveWinRate(s: PerformancePeriodSummary): string {
  return formatWinRate(s.wonPicks, s.lostPicks);
}

function formatDecisiveRoi(s: PerformancePeriodSummary): string {
  const decisive = Math.max(0, s.wonPicks) + Math.max(0, s.lostPicks);
  if (decisive === 0) return "N/A";
  return formatSignedPct(s.roiPct);
}

/**
 * Renders the concise Telegram photo caption for the PNG Performance Scorecard.
 * Guaranteed <= 1024 visible characters.
 */
export function renderPerformancePhotoCaption(input: PerformanceTemplateInput): string {
  const dateDisplay = formatSriLankaDate(input.reportDate) !== "N/A"
    ? formatSriLankaDate(input.reportDate)
    : input.reportDate;

  const lines = [
    `<b>${escapeHtml(BRAND_NAME)}</b> · <i>${escapeHtml(BRAND_SUBTITLE_INTELLIGENCE)}</i>`,
    "",
    "📊 <b>PERFORMANCE REPORT</b>",
    "",
    `📅 ${escapeHtml(dateDisplay)} · Sri Lanka`,
    "",
    `Today: <b>${escapeHtml(formatRecordWlVp(input.today))}</b>`,
    `30-Day Win Rate: <b>${escapeHtml(formatDecisiveWinRate(input.days30))}</b>`,
    `30-Day Simulated ROI: <b>${escapeHtml(formatDecisiveRoi(input.days30))}</b>`,
    "",
    "⚠️ 18+ | Past performance does not guarantee future results.",
  ];

  return truncateHtmlSafe(lines.join("\n"), TELEGRAM_MAX_CAPTION_LENGTH);
}

/**
 * Renders the full text fallback message when PNG generation or photo upload fails.
 * Contains all essential performance metrics (Today, 7D, 30D, Month-to-Date, Drawdown, Recent Form).
 * Guaranteed <= 4096 visible characters.
 */
export function renderPerformanceFallbackText(input: PerformanceTemplateInput): string {
  const dateDisplay = formatSriLankaDate(input.reportDate) !== "N/A"
    ? formatSriLankaDate(input.reportDate)
    : input.reportDate;

  const formatPeriodBlock = (title: string, stats: PerformancePeriodSummary): string => {
    const decisive = stats.wonPicks + stats.lostPicks;
    const winRate = formatDecisiveWinRate(stats);
    const net = decisive > 0 ? formatSignedUnits(stats.netUnits) : "0.00u";
    const roi = formatDecisiveRoi(stats);
    return [
      `<b>${escapeHtml(title)}</b>`,
      `• Record (W/L/V/P): <b>${escapeHtml(formatRecordWlVp(stats))}</b>`,
      `• Settled Win Rate: <b>${escapeHtml(winRate)}</b> · Simulated Net: <b>${escapeHtml(net)}</b> · ROI: <b>${escapeHtml(roi)}</b>`,
    ].join("\n");
  };

  const lines = [
    renderBrandHeader(BRAND_SUBTITLE_INTELLIGENCE),
    "",
    "📊 <b>PERFORMANCE REPORT</b>",
    `📅 ${escapeHtml(dateDisplay)} · Sri Lanka`,
    DIVIDER_HEAVY,
    "",
    formatPeriodBlock("📌 Today (අද දින)", input.today),
    "",
    formatPeriodBlock("📈 7-Day Rolling", input.days7),
    "",
    formatPeriodBlock("🗓️ 30-Day Rolling", input.days30),
  ];

  if (input.monthToDate) {
    lines.push("", formatPeriodBlock("📆 Calendar Month-to-Date", input.monthToDate));
  }

  if (typeof input.maxDrawdownUnits === "number" && Number.isFinite(input.maxDrawdownUnits)) {
    lines.push("", `📉 Max Simulated Drawdown: <b>-${Math.abs(input.maxDrawdownUnits).toFixed(2)}u</b>`);
  }

  if (input.recentForm.length > 0) {
    const icons = input.recentForm
      .slice(0, 10)
      .map((f) => (f === "W" ? "✅" : f === "L" ? "❌" : "⚪"))
      .join(" ");
    lines.push("", `🔥 <b>Recent Form:</b> ${icons}`);
  } else {
    lines.push("", "🔥 <b>Recent Form:</b> <i>No settled picks yet</i>");
  }

  lines.push(
    "",
    DIVIDER_HEAVY,
    "ℹ️ <i>1u flat-stake simulation per decisive settled pick (Won/Lost). Void &amp; Pending excluded from win rate and ROI denominator.</i>",
    "⚠️ 18+ | Responsible Gambling. Past performance does not guarantee future results."
  );

  return truncateHtmlSafe(lines.join("\n"), TELEGRAM_MAX_MESSAGE_LENGTH);
}
