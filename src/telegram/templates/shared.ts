import type { Env } from "../../types";
import brandIdentity from "../../brandIdentity.json";

export const BRAND_NAME = brandIdentity.name.toUpperCase();
export const BRAND_SUBTITLE_INTELLIGENCE = "SPORTS INTELLIGENCE";
export const BRAND_SUBTITLE_ODDS = "ODDS INTELLIGENCE";
export const BRAND_SUBTITLE_LIVE = "LIVE MATCH CENTRE";
export const BRAND_OFFICIAL_HEADER = "FAST X CASH · OFFICIAL";

export const DIVIDER_HEAVY = "━━━━━━━━━━━━━━━━━━";
export const DIVIDER_LIGHT = "──────────────────";

export const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
export const TELEGRAM_MAX_CAPTION_LENGTH = 1024;
export const TELEGRAM_MAX_CALLBACK_BYTES = 64;

export const SCHEDULED_TIP_SLOTS = ["08:00", "12:00", "18:00"] as const;

export type RGB = [number, number, number];

function paletteColor(hex: string): { hex: string; rgb: RGB } {
  return { hex, rgb: [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as RGB };
}
const colors = brandIdentity.colors;
export const BRAND_PALETTE = {
  primaryNavy: paletteColor(colors.background),
  secondarySurface: paletteColor(colors.surface),
  positiveGreen: paletteColor(colors.positive),
  negativeRed: paletteColor(colors.negative),
  pendingAmber: paletteColor(colors.pending),
  infoTeal: paletteColor(colors.blue),
  brandLime: paletteColor(colors.lime),
  secondaryText: paletteColor(colors.muted),
  primaryText: paletteColor(colors.white),
} as const;

export interface TelegramUrlButton {
  text: string;
  url: string;
}

export interface TelegramCallbackButton {
  text: string;
  callback_data: string;
}

export type TelegramInlineButton = TelegramUrlButton | TelegramCallbackButton;

export interface TelegramInlineKeyboard {
  inline_keyboard: TelegramInlineButton[][];
}

/**
 * Escapes dynamic text for Telegram HTML parse mode.
 * @see https://core.telegram.org/bots/api#html-style
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unescapeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * Converts Telegram-formatted HTML into plain text for length calculations and entity-error fallback.
 */
export function stripHtmlToPlainText(html: string): string {
  const withoutTags = String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:b|strong|i|em|u|ins|s|strike|del|code|pre|a|blockquote|tg-spoiler)(?:\s+[^>]*)?>/gi, "");
  return unescapeHtmlEntities(withoutTags);
}

/**
 * Computes rendered character length after Telegram parses HTML tags and entities.
 */
export function visibleTelegramLength(html: string): number {
  return stripHtmlToPlainText(html).length;
}

/**
 * Truncates plain text cleanly without splitting UTF-16 surrogate pairs.
 */
export function truncatePlainText(text: string, maxChars: number): string {
  const clean = String(text || "").trim();
  if (maxChars <= 0) return "";
  const chars = Array.from(clean);
  if (chars.length <= maxChars) return clean;
  if (maxChars === 1) return "…";
  return `${chars.slice(0, maxChars - 1).join("").trimEnd()}…`;
}

const HTML_TOKEN_RE = /(<\/?(?:b|strong|i|em|u|ins|s|strike|del|code|pre|a|blockquote|tg-spoiler)(?:\s+[^>]*)?>|&(?:amp|lt|gt|quot|#39);)/gi;

/**
 * Truncates Telegram HTML safely so rendered length <= maxVisibleChars.
 * Never cuts inside an HTML tag or entity, and always closes open tags cleanly.
 */
export function truncateHtmlSafe(html: string, maxVisibleChars: number): string {
  if (maxVisibleChars <= 0) return "";
  if (visibleTelegramLength(html) <= maxVisibleChars) return html;

  const target = Math.max(1, maxVisibleChars - 1); // reserve 1 char for ellipsis
  const tokens = html.split(HTML_TOKEN_RE).filter((t) => t.length > 0);
  const openTags: string[] = [];
  let out = "";
  let visible = 0;

  for (const token of tokens) {
    if (token.startsWith("<") && token.endsWith(">")) {
      const closeMatch = token.match(/^<\/([a-z-]+)>$/i);
      if (closeMatch) {
        const tag = closeMatch[1].toLowerCase();
        const idx = openTags.lastIndexOf(tag);
        if (idx !== -1) openTags.splice(idx, 1);
        out += token;
      } else {
        const openMatch = token.match(/^<([a-z-]+)(?:\s+[^>]*)?>$/i);
        if (openMatch) openTags.push(openMatch[1].toLowerCase());
        out += token;
      }
      continue;
    }

    if (/^&(?:amp|lt|gt|quot|#39);$/i.test(token)) {
      if (visible + 1 > target) break;
      out += token;
      visible += 1;
      continue;
    }

    const chars = Array.from(token);
    if (visible + chars.length <= target) {
      out += token;
      visible += chars.length;
    } else {
      const remaining = target - visible;
      if (remaining > 0) {
        out += chars.slice(0, remaining).join("").trimEnd();
        visible += remaining;
      }
      break;
    }
  }

  out = `${out.trimEnd()}…`;
  for (let i = openTags.length - 1; i >= 0; i--) {
    out += `</${openTags[i]}>`;
  }
  return out;
}

/**
 * Splits a long Telegram HTML message into valid chunks <= maxVisibleChars (default 4096).
 * Preserves block boundaries when possible and never splits mid-tag or mid-entity.
 */
export function splitHtmlMessage(html: string, maxVisibleChars = TELEGRAM_MAX_MESSAGE_LENGTH): string[] {
  const safeMax = Math.max(64, maxVisibleChars);
  if (visibleTelegramLength(html) <= safeMax) {
    return [html];
  }

  const lines = html.split("\n");
  const chunks: string[] = [];
  let currentLines: string[] = [];
  let currentVisible = 0;

  const flush = () => {
    if (currentLines.length === 0) return;
    chunks.push(currentLines.join("\n"));
    currentLines = [];
    currentVisible = 0;
  };

  for (const line of lines) {
    const lineVisible = visibleTelegramLength(line);
    const separatorCost = currentLines.length > 0 ? 1 : 0;

    if (lineVisible > safeMax) {
      flush();
      chunks.push(truncateHtmlSafe(line, safeMax));
      continue;
    }

    if (currentVisible + separatorCost + lineVisible > safeMax) {
      flush();
    }
    currentLines.push(line);
    currentVisible += (currentLines.length > 1 ? 1 : 0) + lineVisible;
  }

  flush();
  return chunks.length > 0 ? chunks : [truncateHtmlSafe(html, safeMax)];
}

export function renderBrandHeader(subtitle: string = BRAND_SUBTITLE_INTELLIGENCE): string {
  return `<b>${escapeHtml(BRAND_NAME)}</b>\n<i>${escapeHtml(subtitle)}</i>`;
}

export interface SriLankaDateParts {
  year: string;
  month: string;
  day: string;
  monthShort: string;
  hour: number;
  minute: number;
  dateIso: string;
  displayDate: string;
  time24: string;
}

const SL_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function parseValidDate(input?: Date | string | number | null): Date | null {
  if (input === null || input === undefined || input === "") return null;
  if (input instanceof Date) {
    return Number.isFinite(input.getTime()) ? input : null;
  }
  if (typeof input === "number") {
    const d = new Date(input);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  const raw = String(input).trim();
  if (!raw) return null;
  // SQLite datetime('now') produces "YYYY-MM-DD HH:MM:SS" in UTC without Z
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
    ? `${raw.replace(" ", "T")}Z`
    : /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? `${raw}T00:00:00+05:30`
    : raw;
  const parsed = new Date(normalized);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function getSriLankaParts(input?: Date | string | number | null): SriLankaDateParts {
  const date = parseValidDate(input) ?? new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const monthIdx = Math.max(0, Math.min(11, (Number.parseInt(month, 10) || 1) - 1));
  const monthShort = SL_MONTH_NAMES[monthIdx] || month;
  const hourNum = (Number.parseInt(get("hour"), 10) || 0) % 24;
  const minuteNum = Number.parseInt(get("minute"), 10) || 0;
  const hourStr = String(hourNum).padStart(2, "0");
  const minStr = String(minuteNum).padStart(2, "0");

  return {
    year,
    month,
    day,
    monthShort,
    hour: hourNum,
    minute: minuteNum,
    dateIso: `${year}-${month}-${day}`,
    displayDate: `${day} ${monthShort} ${year}`,
    time24: `${hourStr}:${minStr}`,
  };
}

export function formatSriLankaDate(input?: Date | string | number | null): string {
  const parsed = parseValidDate(input);
  if (!parsed) return "N/A";
  return getSriLankaParts(parsed).displayDate;
}

export function formatSriLankaDateIso(input?: Date | string | number | null): string {
  const parsed = parseValidDate(input);
  if (!parsed) return getSriLankaParts(new Date()).dateIso;
  return getSriLankaParts(parsed).dateIso;
}

export function formatSriLankaTime(input?: Date | string | number | null): string {
  const parsed = parseValidDate(input);
  if (!parsed) return "N/A";
  return `${getSriLankaParts(parsed).time24} SL`;
}

export function formatSriLankaDateTime(input?: Date | string | number | null): string {
  const parsed = parseValidDate(input);
  if (!parsed) return "N/A";
  const p = getSriLankaParts(parsed);
  return `${p.day} ${p.monthShort} · ${p.time24} SL`;
}

export function formatSriLankaKickoff(input?: Date | string | number | null): string {
  const parsed = parseValidDate(input);
  if (!parsed) return "TBD";
  const p = getSriLankaParts(parsed);
  return `${p.day} ${p.monthShort}, ${p.time24}`;
}

/**
 * Computes the next scheduled Sri Lanka tip update slot (08:00, 12:00, 18:00 SL),
 * accurately handling midnight, month-end, and year-end rollovers in Asia/Colombo.
 */
export function computeNextTipSlot(currentSlot?: string | null, now: Date = new Date()): string {
  const slNow = getSriLankaParts(now);
  const slotClean = String(currentSlot || "").trim();

  // Compute tomorrow's Sri Lanka date using exact UTC+05:30 arithmetic
  const tomorrowDate = new Date(Date.parse(`${slNow.dateIso}T12:00:00+05:30`) + 24 * 3600_000);
  const slTomorrow = getSriLankaParts(tomorrowDate);

  if (slotClean === "08:00") return `12:00 SL (${slNow.day} ${slNow.monthShort})`;
  if (slotClean === "12:00") return `18:00 SL (${slNow.day} ${slNow.monthShort})`;
  if (slotClean === "18:00") return `08:00 SL (${slTomorrow.day} ${slTomorrow.monthShort})`;

  const currentMinutes = slNow.hour * 60 + slNow.minute;
  for (const slot of SCHEDULED_TIP_SLOTS) {
    const [h, m] = slot.split(":").map((v) => Number.parseInt(v, 10));
    if (currentMinutes < h * 60 + m) {
      return `${slot} SL (${slNow.day} ${slNow.monthShort})`;
    }
  }
  return `08:00 SL (${slTomorrow.day} ${slTomorrow.monthShort})`;
}

export function formatOdds(odds: number | null | undefined): string {
  if (typeof odds !== "number" || !Number.isFinite(odds) || odds <= 1.0) return "N/A";
  return odds.toFixed(2);
}

export function formatProbabilityPct(prob: number | null | undefined): string {
  if (typeof prob !== "number" || !Number.isFinite(prob) || prob <= 0 || prob > 1) return "N/A";
  return `${(prob * 100).toFixed(1)}%`;
}

export function formatEvPct(ev: number | null | undefined): string {
  if (typeof ev !== "number" || !Number.isFinite(ev)) return "N/A";
  const pct = ev * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

export function calculateFairOdds(consensusProb: number | null | undefined): number | null {
  if (typeof consensusProb !== "number" || !Number.isFinite(consensusProb) || consensusProb <= 0.01 || consensusProb >= 0.999) {
    return null;
  }
  return 1 / consensusProb;
}

export function formatSignedUnits(units: number | null | undefined): string {
  if (typeof units !== "number" || !Number.isFinite(units)) return "N/A";
  const rounded = Math.abs(units) < 0.005 ? 0 : units;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(2)}u`;
}

export function formatSignedPct(pct: number | null | undefined): string {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return "N/A";
  const rounded = Math.abs(pct) < 0.05 ? 0 : pct;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

export function formatWinRate(won: number, lost: number): string {
  const decisive = Math.max(0, won) + Math.max(0, lost);
  if (decisive === 0) return "N/A";
  return `${((Math.max(0, won) / decisive) * 100).toFixed(1)}%`;
}

export function formatIndexBadge(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function cleanLeagueTitle(title?: string | null): string {
  if (!title) return "";
  return String(title)
    .replace(/^English\s+/i, "")
    .replace(/^UEFA\s+/i, "UEFA ")
    .replace(/^Mixed\s+Martial\s+Arts\s*-\s*/i, "")
    .replace(/^UFC\s*-\s*/i, "UFC ")
    .replace(/^Ice\s+Hockey\s*-\s*/i, "")
    .replace(/\s+Tour$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveSportInfo(
  sportKey?: string | null,
  sportTitle?: string | null,
  fallbackEmoji?: string
): { emoji: string; sportName: string; league: string } {
  const combined = `${sportKey || ""} ${sportTitle || ""}`.toLowerCase();
  const league = cleanLeagueTitle(sportTitle);

  if (combined.includes("cricket")) return { emoji: "🏏", sportName: "Cricket", league };
  if (combined.includes("soccer") || combined.includes("football")) return { emoji: "⚽", sportName: "Football", league };
  if (combined.includes("basketball") || combined.includes("nba")) return { emoji: "🏀", sportName: "Basketball", league };
  if (combined.includes("table") && combined.includes("tennis")) return { emoji: "🏓", sportName: "Table Tennis", league };
  if (combined.includes("tennis") || combined.includes("atp") || combined.includes("wta")) return { emoji: "🎾", sportName: "Tennis", league };
  if (combined.includes("esport") || combined.includes("cs2") || combined.includes("dota") || combined.includes("valorant")) {
    return { emoji: "🎮", sportName: "Esports", league };
  }
  if (combined.includes("mma") || combined.includes("ufc") || combined.includes("boxing") || combined.includes("bellator")) {
    return { emoji: "🥊", sportName: "MMA", league };
  }
  if (combined.includes("baseball") || combined.includes("mlb")) return { emoji: "⚾", sportName: "Baseball", league };
  if (combined.includes("icehockey") || combined.includes("ice_hockey") || combined.includes("nhl")) {
    return { emoji: "🏒", sportName: "Ice Hockey", league };
  }
  if (combined.includes("rugby") || combined.includes("nrl")) return { emoji: "🏉", sportName: "Rugby", league };
  return { emoji: fallbackEmoji || "🏆", sportName: "Sports", league };
}

export function formatMarketLabel(market?: string | null): string {
  const key = String(market || "h2h").trim().toLowerCase();
  if (!key || key === "h2h" || key === "1x2") return "1X2 (Match Result)";
  if (key === "totals" || key.includes("over") || key.includes("under") || key === "o/u") return "Over / Under";
  if (key === "spreads" || key.includes("handicap")) return "Handicap";
  return key.toUpperCase();
}

export function formatSelectionLabel(selection: string, market?: string | null): string {
  const clean = String(selection || "").trim();
  if (!clean) return "N/A";
  const key = String(market || "h2h").trim().toLowerCase();
  if (key === "h2h" || key === "1x2") {
    if (/^draw$/i.test(clean)) return "Draw";
    if (/\bwin$/i.test(clean)) return clean;
    return `${clean} Win`;
  }
  return clean;
}

export function formatPickStatusBadge(result?: string | null): string {
  switch (String(result || "PENDING").toUpperCase()) {
    case "WON":
      return "✅ WON";
    case "LOST":
      return "❌ LOST";
    case "VOID":
      return "⚪ VOID";
    default:
      return "⏳ PENDING";
  }
}

export function formatMatchStatusBadge(statusText?: string | null, completed?: boolean): string {
  const raw = String(statusText || "").trim().toUpperCase();
  if (raw.includes("POSTPON")) return "⏸️ POSTPONED";
  if (raw.includes("CANCEL")) return "🚫 CANCELLED";
  if (raw.includes("SUSPEND") || raw.includes("INTERRUPT") || raw.includes("ABANDON")) return "⚠️ SUSPENDED";
  if (completed || raw === "FT" || raw === "FULL TIME" || raw === "FINISHED" || raw === "FINAL") {
    return "🏁 FULL TIME";
  }
  if (raw === "UPCOMING" || raw === "SCHEDULED" || raw === "NS") return "🕒 UPCOMING";
  return "🔴 LIVE";
}

export function isValidPublicHttpUrl(url?: string | null): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) return false;
  try {
    const parsed = new URL(trimmed);
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidCallbackData(data: string): boolean {
  if (!data || typeof data !== "string") return false;
  return new TextEncoder().encode(data).length <= TELEGRAM_MAX_CALLBACK_BYTES;
}

export function normalizeChatId(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  if (!trimmed) return "";
  return trimmed.startsWith("@") ? trimmed : trimmed.replace(/^id:\s*/i, "").trim();
}

/**
 * Resolves the public Telegram channel target (TIPS_CHANNEL_ID or CHANNEL_USERNAME)
 * while guaranteeing it can never accidentally route to ADMIN_CHANNEL_ID.
 */
export function resolvePublicChannelTarget(env: Partial<Env>, preferUsername = false): string {
  const primary = preferUsername
    ? normalizeChatId(env.CHANNEL_USERNAME || env.TIPS_CHANNEL_ID)
    : normalizeChatId(env.TIPS_CHANNEL_ID || env.CHANNEL_USERNAME);
  if (!primary) return "";
  const adminTarget = normalizeChatId(env.ADMIN_CHANNEL_ID);
  if (adminTarget && primary.toLowerCase() === adminTarget.toLowerCase()) {
    return "";
  }
  return primary;
}

/**
 * Builds a public Telegram message permalink (https://t.me/<username>/<message_id>)
 * when a valid public channel username is configured.
 */
export function buildPublicChannelMessageLink(env: Partial<Env>, messageId: number): string | null {
  if (!Number.isSafeInteger(messageId) || messageId <= 0) return null;
  const candidates = [env.CHANNEL_USERNAME, env.CHANNEL_URL, env.TIPS_CHANNEL_URL];
  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("@")) {
      const username = trimmed.slice(1).trim();
      if (/^[A-Za-z0-9_]{4,}$/.test(username)) {
        return `https://t.me/${username}/${messageId}`;
      }
      continue;
    }
    try {
      const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
      if (parsed.hostname === "t.me" || parsed.hostname === "telegram.me") {
        const seg = parsed.pathname.replace(/^\/+/, "").split("/")[0] || "";
        if (seg && !seg.startsWith("+") && seg !== "joinchat" && seg !== "c" && /^[A-Za-z0-9_]{4,}$/.test(seg)) {
          return `https://t.me/${seg}/${messageId}`;
        }
      }
    } catch {
      // ignore invalid URL candidates
    }
  }
  return null;
}

export function resolveBotPerformanceUrl(env: Partial<Env>): string | undefined {
  const botUsername = (env.BOT_USERNAME || "").trim().replace(/^@/, "");
  if (botUsername && /^[A-Za-z0-9_]{4,}$/.test(botUsername)) {
    return `https://t.me/${botUsername}?start=roi`;
  }
  const base = (env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");
  if (isValidPublicHttpUrl(base)) {
    return `${base}/#tips`;
  }
  return undefined;
}

export interface TelegramSendResult {
  ok: boolean;
  messageId: number | null;
  messageIds: number[];
  description?: string;
}

export interface TelegramEditResult {
  ok: boolean;
  notModified?: boolean;
  uneditable?: boolean;
  description?: string;
}

function isEntityParseError(description?: string): boolean {
  const lower = String(description || "").toLowerCase();
  return lower.includes("can't parse entities") || lower.includes("unsupported start tag") || lower.includes("unclosed start tag");
}

function isNotModifiedError(description?: string): boolean {
  return String(description || "").toLowerCase().includes("message is not modified");
}

function isUneditableError(description?: string): boolean {
  const lower = String(description || "").toLowerCase();
  return (
    lower.includes("message to edit not found") ||
    lower.includes("message can't be edited") ||
    lower.includes("message_id_invalid")
  );
}

/**
 * Sends a Telegram HTML message with automatic 4096-character splitting,
 * bounded 429 retry, and plain-text fallback on entity parse failures.
 */
export async function sendTelegramHtmlMessage(
  botToken: string,
  chatId: string,
  htmlText: string,
  replyMarkup?: TelegramInlineKeyboard
): Promise<TelegramSendResult> {
  if (!botToken || !chatId) {
    return { ok: false, messageId: null, messageIds: [], description: "Missing bot token or chat target" };
  }

  const chunks = splitHtmlMessage(htmlText, TELEGRAM_MAX_MESSAGE_LENGTH);
  const messageIds: number[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const isLast = i === chunks.length - 1;
    const basePayload: Record<string, unknown> = {
      chat_id: chatId,
      text: chunk,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    };
    if (isLast && replyMarkup && replyMarkup.inline_keyboard.length > 0) {
      basePayload.reply_markup = replyMarkup;
    }

    const sendOnce = async (payload: Record<string, unknown>) => {
      const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json().catch(() => ({ ok: false }))) as {
        ok?: boolean;
        description?: string;
        parameters?: { retry_after?: number };
        result?: { message_id?: number };
      };
      return { resp, data };
    };

    let { resp, data } = await sendOnce(basePayload);

    if (resp.status === 429 && data.parameters?.retry_after && data.parameters.retry_after <= 5) {
      await new Promise((r) => setTimeout(r, data.parameters!.retry_after! * 1000));
      ({ resp, data } = await sendOnce(basePayload));
    }

    if (!data.ok && isEntityParseError(data.description)) {
      const fallbackPayload: Record<string, unknown> = {
        ...basePayload,
        text: truncatePlainText(stripHtmlToPlainText(chunk), TELEGRAM_MAX_MESSAGE_LENGTH),
      };
      delete fallbackPayload.parse_mode;
      ({ resp, data } = await sendOnce(fallbackPayload));
    }

    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        messageId: messageIds[0] ?? null,
        messageIds,
        description: data.description || `HTTP ${resp.status}`,
      };
    }

    if (typeof data.result?.message_id === "number") {
      messageIds.push(data.result.message_id);
    }
  }

  return {
    ok: true,
    messageId: messageIds[0] ?? null,
    messageIds,
  };
}

/**
 * Edits an existing Telegram HTML message safely:
 * - Caps length safely at 4096 visible characters
 * - Treats "message is not modified" as idempotent success
 * - Flags deleted/uneditable messages so callers can recover cleanly
 * - Falls back to plain text on entity parse errors
 */
export async function editTelegramHtmlMessage(
  botToken: string,
  chatId: string,
  messageId: number,
  htmlText: string,
  replyMarkup?: TelegramInlineKeyboard
): Promise<TelegramEditResult> {
  if (!botToken || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0) {
    return { ok: false, description: "Invalid Telegram edit parameters" };
  }

  const safeHtml = truncateHtmlSafe(htmlText, TELEGRAM_MAX_MESSAGE_LENGTH);
  const basePayload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text: safeHtml,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (replyMarkup && replyMarkup.inline_keyboard.length > 0) {
    basePayload.reply_markup = replyMarkup;
  }

  const editOnce = async (payload: Record<string, unknown>) => {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({ ok: false }))) as {
      ok?: boolean;
      description?: string;
      parameters?: { retry_after?: number };
    };
    return { resp, data };
  };

  let { resp, data } = await editOnce(basePayload);

  if (resp.status === 429 && data.parameters?.retry_after && data.parameters.retry_after <= 5) {
    await new Promise((r) => setTimeout(r, data.parameters!.retry_after! * 1000));
    ({ resp, data } = await editOnce(basePayload));
  }

  if (!data.ok && isNotModifiedError(data.description)) {
    return { ok: true, notModified: true };
  }

  if (!data.ok && isEntityParseError(data.description)) {
    const fallbackPayload: Record<string, unknown> = {
      ...basePayload,
      text: truncatePlainText(stripHtmlToPlainText(safeHtml), TELEGRAM_MAX_MESSAGE_LENGTH),
    };
    delete fallbackPayload.parse_mode;
    ({ resp, data } = await editOnce(fallbackPayload));
    if (!data.ok && isNotModifiedError(data.description)) {
      return { ok: true, notModified: true };
    }
  }

  if (!resp.ok || !data.ok) {
    return {
      ok: false,
      uneditable: isUneditableError(data.description),
      description: data.description || `HTTP ${resp.status}`,
    };
  }

  return { ok: true };
}
