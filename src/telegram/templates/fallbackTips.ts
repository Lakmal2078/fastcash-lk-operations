import {
  BRAND_SUBTITLE_INTELLIGENCE,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  computeNextTipSlot,
  escapeHtml,
  formatSriLankaDate,
  isValidPublicHttpUrl,
  renderBrandHeader,
  truncateHtmlSafe,
  type TelegramInlineButton,
  type TelegramInlineKeyboard,
} from "./shared";

export type MarketScanStatus = "NO_QUALIFYING_PICKS" | "API_ERROR" | "RATE_LIMITED" | "STALE_DATA" | "INCOMPLETE_SCAN";

export interface MarketScanCompleteInput {
  slot: string;
  date?: Date | string;
  now?: Date;
  scannedMatches?: number;
  sportsChecked?: number;
  qualifiedPicks?: number;
  status?: MarketScanStatus;
  joinUrl?: string;
}

/**
 * Classifies a scan failure reason into a safe, user-facing service status
 * without exposing API keys, stack traces, or internal details.
 */
export function classifyScanFailureReason(reason?: string | null): MarketScanStatus {
  const lower = String(reason || "").toLowerCase();
  if (!lower || lower.includes("no qualifying candidates")) {
    return "NO_QUALIFYING_PICKS";
  }
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("credit") || lower.includes("quota") || lower.includes("budget")) {
    return "RATE_LIMITED";
  }
  if (lower.includes("stale") || lower.includes("expired")) {
    return "STALE_DATA";
  }
  if (lower.includes("partial") || lower.includes("incomplete") || lower.includes("timeout")) {
    return "INCOMPLETE_SCAN";
  }
  return "API_ERROR";
}

export function renderMarketScanComplete(input: MarketScanCompleteInput): string {
  const now = input.now ?? new Date();
  const dateLabel = formatSriLankaDate(input.date ?? now);
  const slotLabel = String(input.slot || "").trim() || "Scheduled";
  const nextSlot = computeNextTipSlot(input.slot, now);
  const status = input.status ?? "NO_QUALIFYING_PICKS";

  if (status !== "NO_QUALIFYING_PICKS") {
    return renderMarketScanServiceNotice({ ...input, status, now });
  }

  const scanned = Math.max(0, Math.floor(Number(input.scannedMatches ?? 0) || 0));
  const sports = Math.max(0, Math.floor(Number(input.sportsChecked ?? 0) || 0));
  const qualified = Math.max(0, Math.floor(Number(input.qualifiedPicks ?? 0) || 0));

  const lines = [
    renderBrandHeader(BRAND_SUBTITLE_INTELLIGENCE),
    "",
    "🛡️ <b>MARKET SCAN COMPLETE</b>",
    "",
    `📅 ${escapeHtml(dateLabel)} · ${escapeHtml(slotLabel)} SL 🇱🇰`,
    "",
    "ℹ️ මෙම වාරයේ අපගේ විශ්ලේෂණ",
    "නිර්ණායක සම්පූර්ණ කළ තරඟ",
    "හමු නොවීය.",
    "",
    "📊 <b>SCAN SUMMARY</b>",
    "",
    `🔍 Matches Scanned: <b>${scanned}</b>`,
    `🌐 Sports Checked: <b>${sports}</b>`,
    `🎯 Qualified Picks: <b>${qualified}</b>`,
    "",
    `⏰ Next Update: <b>${escapeHtml(nextSlot)}</b>`,
    "",
    "ප්‍රමාණයට වඩා විශ්ලේෂණයේ",
    "ගුණාත්මකභාවයට ප්‍රමුඛත්වය දෙමු.",
    "",
    "⚠️ 18+ | Responsible Gambling",
  ];

  if (isValidPublicHttpUrl(input.joinUrl)) {
    lines.push("", `📣 <a href="${escapeHtml(input.joinUrl)}">FAST X CASH Official Channel</a>`);
  }

  return truncateHtmlSafe(lines.join("\n"), TELEGRAM_MAX_MESSAGE_LENGTH);
}

/**
 * Renders a transparent service-status notice when an automated market scan
 * could not complete normally (API outage, rate limit, stale data, or incomplete scan).
 * Never exposes internal error messages, credentials, or stack traces.
 */
export function renderMarketScanServiceNotice(input: MarketScanCompleteInput): string {
  const now = input.now ?? new Date();
  const dateLabel = formatSriLankaDate(input.date ?? now);
  const slotLabel = String(input.slot || "").trim() || "Scheduled";
  const nextSlot = computeNextTipSlot(input.slot, now);
  const status = input.status ?? "API_ERROR";

  const statusDetail: Record<Exclude<MarketScanStatus, "NO_QUALIFYING_PICKS">, { badge: string; sinhala: string; english: string }> = {
    RATE_LIMITED: {
      badge: "⏳ DATA FEED THROTTLED",
      sinhala: "මෙම වාරයේ බාහිර odds දත්ත සැපයුම තාවකාලිකව සීමා වී ඇති බැවින් සම්පූර්ණ විශ්ලේෂණය සිදු කළ නොහැකි විය.",
      english: "External odds provider quota or rate limit was reached during this window.",
    },
    STALE_DATA: {
      badge: "🕒 MARKET DATA EXPIRED",
      sinhala: "මෙම වාරයේ ලැබුණු වෙළඳපොළ දත්ත යාවත්කාලීන නොවූ බැවින් අවිනිශ්චිත tips පළ කිරීම අත්හිටුවන ලදී.",
      english: "Market odds snapshots did not meet freshness requirements.",
    },
    INCOMPLETE_SCAN: {
      badge: "⚠️ INCOMPLETE MARKET SCAN",
      sinhala: "දත්ත සැපයුම් බාධාවක් හේතුවෙන් මෙම වාරයේ තරඟ පරීක්ෂාව අසම්පූර්ණ විය.",
      english: "Market scan did not complete across all feeds; unverified picks were withheld.",
    },
    API_ERROR: {
      badge: "⚠️ MARKET DATA UNAVAILABLE",
      sinhala: "බාහිර odds දත්ත සැපයුම තාවකාලිකව ලබාගත නොහැකි වූ බැවින් මෙම වාරයේ tips පළ නොකෙරේ.",
      english: "Live market data is temporarily unavailable. Picks are withheld until verified data resumes.",
    },
  };

  const info = statusDetail[status === "NO_QUALIFYING_PICKS" ? "API_ERROR" : status];

  const lines = [
    renderBrandHeader(BRAND_SUBTITLE_INTELLIGENCE),
    "",
    `<b>${info.badge}</b>`,
    "",
    `📅 ${escapeHtml(dateLabel)} · ${escapeHtml(slotLabel)} SL 🇱🇰`,
    "",
    `ℹ️ ${escapeHtml(info.sinhala)}`,
    `<i>${escapeHtml(info.english)}</i>`,
    "",
    `⏰ Next Update: <b>${escapeHtml(nextSlot)}</b>`,
    "",
    "⚠️ 18+ | Responsible Gambling",
  ];

  if (isValidPublicHttpUrl(input.joinUrl)) {
    lines.push("", `📣 <a href="${escapeHtml(input.joinUrl)}">FAST X CASH Official Channel</a>`);
  }

  return truncateHtmlSafe(lines.join("\n"), TELEGRAM_MAX_MESSAGE_LENGTH);
}

/**
 * Builds a clean, non-promotional keyboard for no-qualifying-picks / scan-status messages.
 * Deliberately excludes direct betting promotional buttons.
 */
export function buildMarketScanKeyboard(options: {
  performanceUrl?: string;
  channelUrl?: string;
}): TelegramInlineKeyboard {
  const row: TelegramInlineButton[] = [];
  if (isValidPublicHttpUrl(options.performanceUrl)) {
    row.push({ text: "📊 Performance History", url: options.performanceUrl });
  }
  if (isValidPublicHttpUrl(options.channelUrl)) {
    row.push({ text: "📣 Official Channel", url: options.channelUrl });
  }
  return { inline_keyboard: row.length > 0 ? [row] : [] };
}
