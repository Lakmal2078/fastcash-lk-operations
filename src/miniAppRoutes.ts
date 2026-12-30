/**
 * Authenticated JSON API routes for the FAST X CASH Telegram Mini App.
 * Every endpoint verifies Telegram `initData` via HMAC-SHA256 using BOT_TOKEN.
 */
import type { Env } from "./types";
import { verifyTelegramInitData, type TelegramMiniAppUser } from "./miniAppAuth";
import { securityHeaders } from "./security";
import {
  addSupportTicketMessage,
  consumeRateLimitBuckets,
  createSupportTicket,
  getSafetyPreferences,
  getSupportTicketById,
  getSupportTicketMessages,
  getUser,
  getUserReferralSummary,
  getUserSupportTickets,
  getUserTransactionsForMiniApp,
  isUserRestrictedFromDeposits,
  saveUser,
  setSupportTicketStatus,
  setUserLanguage,
  upsertSafetyPreferences,
  type MiniAppTransactionItem,
} from "./db";
import { getPublicTips } from "./publicTips";
import { getTransactionLimits } from "./utils";

const MAX_MINIAPP_BODY_BYTES = 8 * 1024;
const MINIAPP_READ_LIMIT = 60;
const MINIAPP_READ_WINDOW_MS = 60_000;
const MINIAPP_WRITE_LIMIT = 20;
const MINIAPP_WRITE_WINDOW_MS = 60_000;

function miniAppJson(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...securityHeaders(),
      "Cache-Control": "private, no-store, max-age=0, must-revalidate",
      Vary: "X-Telegram-Init-Data",
      ...(extraHeaders || {}),
    },
  });
}

function stripControlChars(input: string, allowNewlines: boolean): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 127) continue;
    if (code < 32) {
      if (allowNewlines && (code === 9 || code === 10 || code === 13)) {
        out += input[i];
      } else if (!allowNewlines) {
        out += " ";
      }
      continue;
    }
    out += input[i];
  }
  return out;
}

function sanitizeSingleLine(raw: unknown, maxLen: number): string {
  return stripControlChars(String(raw ?? ""), false)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeMultiline(raw: unknown, maxLen: number): string {
  return stripControlChars(String(raw ?? ""), true)
    .trim()
    .slice(0, maxLen);
}

async function readBoundedJson(request: Request, maxBytes = MAX_MINIAPP_BODY_BYTES): Promise<Record<string, unknown> | null> {
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function authenticateMiniAppRequest(
  request: Request,
  env: Env
): Promise<{ ok: true; user: TelegramMiniAppUser; startParam: string | null } | { ok: false; response: Response }> {
  const initData = request.headers.get("X-Telegram-Init-Data") || "";
  const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN || "");
  if (!verified.ok) {
    return {
      ok: false,
      response: miniAppJson({ ok: false, code: verified.code, error: verified.error }, 401),
    };
  }
  return { ok: true, user: verified.user, startParam: verified.startParam };
}

async function enforceRateLimit(
  env: Env,
  userId: number,
  scope: "read" | "write"
): Promise<Response | null> {
  if (!env.DB || typeof env.DB.prepare !== "function") return null;
  const limit = scope === "write" ? MINIAPP_WRITE_LIMIT : MINIAPP_READ_LIMIT;
  const windowMs = scope === "write" ? MINIAPP_WRITE_WINDOW_MS : MINIAPP_READ_WINDOW_MS;
  try {
    const [bucket] = await consumeRateLimitBuckets(
      env.DB,
      [{ key: `miniapp:${scope}:${userId}`, limit, windowMs }],
      Date.now()
    );
    if (bucket && !bucket.consumed) {
      return miniAppJson(
        { ok: false, code: "RATE_LIMITED", error: "Too many requests. Please wait a moment." },
        429,
        { "Retry-After": "60" }
      );
    }
  } catch {
    // Allow if rate-limit table is unavailable in minimal mocks
  }
  return null;
}

function serializeSafety(safety: Record<string, unknown> | null | undefined) {
  const selfExcluded = Boolean(safety?.self_excluded);
  const coolingOffUntil = safety?.cooling_off_until ? String(safety.cooling_off_until) : null;
  const coolingOffMs = coolingOffUntil ? Date.parse(coolingOffUntil) : NaN;
  const coolingOffActive = Number.isFinite(coolingOffMs) && coolingOffMs > Date.now();
  const rawLimit = safety?.deposit_limit_lkr;
  const parsedLimit = rawLimit != null && rawLimit !== "" ? Number(rawLimit) : NaN;

  return {
    ageConfirmed: Boolean(safety?.age_confirmed),
    ageConfirmedAt: safety?.age_confirmed_at ? String(safety.age_confirmed_at) : null,
    termsAcceptedAt: safety?.terms_accepted_at ? String(safety.terms_accepted_at) : null,
    selfExcluded,
    coolingOffUntil,
    coolingOffActive,
    depositLimitLkr: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : null,
    notifyTransactions: safety ? Boolean(safety.notify_transactions) : true,
    notifySupport: safety ? Boolean(safety.notify_support) : true,
    notifySports: safety ? Boolean(safety.notify_sports) : false,
    promoOptIn: safety && !selfExcluded ? Boolean(safety.promotional_messages) : false,
  };
}

function summarizeTransactions(transactions: MiniAppTransactionItem[]) {
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  let deposits = 0;
  let withdrawals = 0;
  for (const tx of transactions) {
    const status = String(tx.status || "PENDING").toUpperCase();
    if (status === "PENDING") pending++;
    else if (status === "APPROVED") approved++;
    else if (status === "REJECTED") rejected++;
    if (tx.kind === "DEPOSIT") deposits++;
    else withdrawals++;
  }
  return {
    total: transactions.length,
    pending,
    approved,
    rejected,
    deposits,
    withdrawals,
  };
}

function serializeTicket(tk: Record<string, unknown>) {
  return {
    id: Number(tk.id),
    category: String(tk.category || "GENERAL").toUpperCase(),
    subject: String(tk.subject || "Support"),
    status: String(tk.status || "OPEN").toUpperCase(),
    createdAt: String(tk.created_at || ""),
    updatedAt: tk.updated_at ? String(tk.updated_at) : null,
  };
}

type MiniAppTicketCategory = "DEPOSIT" | "WITHDRAWAL" | "ACCOUNT" | "GENERAL" | "SAFETY";
const VALID_TICKET_CATEGORIES = new Set<MiniAppTicketCategory>(["DEPOSIT", "WITHDRAWAL", "ACCOUNT", "GENERAL", "SAFETY"]);
const VALID_TX_STATUSES = new Set(["PENDING", "APPROVED", "REJECTED"]);
const VALID_TX_KINDS = new Set(["DEPOSIT", "WITHDRAWAL"]);

export async function handleMiniAppApiRequest(
  request: Request,
  env: Env
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!path.startsWith("/api/miniapp/")) {
    return null;
  }

  const auth = await authenticateMiniAppRequest(request, env);
  if (!auth.ok) return auth.response;

  const user = auth.user;
  const userId = user.id;

  // ── GET /api/miniapp/bootstrap ──────────────────────────────────────────
  if (path === "/api/miniapp/bootstrap") {
    if (method !== "GET") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "read");
    if (limited) return limited;

    // Ensure user exists in DB on first Mini App visit
    const existing = await getUser(env.DB, userId).catch(() => null);
    if (!existing) {
      await saveUser(env.DB, userId, user.username || null, user.first_name || null, null).catch(() => {});
    }

    const [transactions, safety, referralSummary, tickets, restriction] = await Promise.all([
      getUserTransactionsForMiniApp(env.DB, userId, 20).catch(() => []),
      getSafetyPreferences(env.DB, userId).catch(() => null),
      getUserReferralSummary(env.DB, userId).catch(() => ({ totalReferrals: 0, activeReferrals: 0, totalVolume: 0 })),
      getUserSupportTickets(env.DB, userId, 12).catch(() => []),
      isUserRestrictedFromDeposits(env.DB, userId),
    ]);

    const botUsername = (env.BOT_USERNAME || "").trim().replace(/^@/, "");
    const limits = getTransactionLimits(env);
    const lang = existing?.language || (user.language_code === "en" || user.language_code === "ta" ? user.language_code : "si");

    return miniAppJson({
      ok: true,
      serverTime: new Date().toISOString(),
      startParam: auth.startParam,
      user: {
        id: userId,
        firstName: user.first_name || existing?.first_name || "Member",
        username: user.username || existing?.username || null,
        language: lang,
      },
      limits,
      depositRestriction: restriction,
      bot: {
        username: botUsername || null,
        channelUrl: (env.CHANNEL_URL || "").trim() || null,
      },
      transactions,
      transactionsSummary: summarizeTransactions(transactions),
      safety: serializeSafety(safety),
      referrals: {
        // Privacy-safe aggregates ONLY — never expose third-party names or amounts
        totalReferrals: referralSummary.totalReferrals,
        activeReferrals: referralSummary.activeReferrals,
        referralLink: botUsername ? `https://t.me/${botUsername}?start=ref${userId}` : null,
      },
      tickets: tickets.map((tk: Record<string, unknown>) => serializeTicket(tk)),
    });
  }

  // ── GET /api/miniapp/transactions ───────────────────────────────────────
  if (path === "/api/miniapp/transactions") {
    if (method !== "GET") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "read");
    if (limited) return limited;

    const rawLimit = Number.parseInt(url.searchParams.get("limit") || "20", 10);
    const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(30, rawLimit)) : 20;
    const statusFilter = (url.searchParams.get("status") || "").trim().toUpperCase();
    const kindFilter = (url.searchParams.get("kind") || "").trim().toUpperCase();

    const [allTransactions, restriction] = await Promise.all([
      getUserTransactionsForMiniApp(env.DB, userId, safeLimit),
      isUserRestrictedFromDeposits(env.DB, userId),
    ]);

    const filtered = allTransactions.filter((tx) => {
      if (statusFilter && VALID_TX_STATUSES.has(statusFilter) && String(tx.status).toUpperCase() !== statusFilter) {
        return false;
      }
      if (kindFilter && VALID_TX_KINDS.has(kindFilter) && tx.kind !== kindFilter) {
        return false;
      }
      return true;
    });

    return miniAppJson({
      ok: true,
      refreshedAt: new Date().toISOString(),
      transactions: filtered,
      summary: summarizeTransactions(allTransactions),
      depositRestriction: restriction,
    });
  }

  // ── GET /api/miniapp/sports ─────────────────────────────────────────────
  if (path === "/api/miniapp/sports") {
    if (method !== "GET") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "read");
    if (limited) return limited;

    const payload = await getPublicTips(env, 12);
    return miniAppJson(payload);
  }

  // ── GET /api/miniapp/tickets/:id ────────────────────────────────────────
  const ticketMatch = path.match(/^\/api\/miniapp\/tickets\/(\d+)$/);
  if (ticketMatch) {
    if (method !== "GET") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "read");
    if (limited) return limited;

    const ticketId = Number.parseInt(ticketMatch[1], 10);
    const ticket = await getSupportTicketById(env.DB, ticketId);
    if (!ticket || Number(ticket.user_id) !== userId) {
      return miniAppJson({ ok: false, error: "Ticket not found" }, 404);
    }
    let messages: any[];
    try {
      messages = await getSupportTicketMessages(env.DB, ticketId, 30);
    } catch {
      return miniAppJson({ ok: false, error: "Ticket messages are temporarily unavailable" }, 503);
    }
    return miniAppJson({
      ok: true,
      refreshedAt: new Date().toISOString(),
      ticket: serializeTicket(ticket),
      messages: messages.map((m: Record<string, unknown>) => ({
        id: Number(m.id),
        senderRole: String(m.sender_role || "USER").toUpperCase(),
        message: String(m.message || ""),
        createdAt: String(m.created_at || ""),
      })),
    });
  }

  // ── GET & POST /api/miniapp/tickets ─────────────────────────────────────
  if (path === "/api/miniapp/tickets") {
    if (method === "GET") {
      const limited = await enforceRateLimit(env, userId, "read");
      if (limited) return limited;
      const tickets = await getUserSupportTickets(env.DB, userId, 12).catch(() => []);
      return miniAppJson({
        ok: true,
        refreshedAt: new Date().toISOString(),
        tickets: tickets.map((tk: Record<string, unknown>) => serializeTicket(tk)),
      });
    }

    if (method !== "POST") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "write");
    if (limited) return limited;

    const body = await readBoundedJson(request);
    if (!body) return miniAppJson({ ok: false, error: "Invalid JSON payload" }, 400);

    const rawCategory = sanitizeSingleLine(body.category || "GENERAL", 20).toUpperCase() as MiniAppTicketCategory;
    const category: MiniAppTicketCategory = VALID_TICKET_CATEGORIES.has(rawCategory) ? rawCategory : "GENERAL";
    const subject = sanitizeSingleLine(body.subject, 120);
    const message = sanitizeMultiline(body.message, 1000);

    if (subject.length < 3 || message.length < 3) {
      return miniAppJson({ ok: false, error: "Subject and message must be at least 3 characters." }, 400);
    }

    const ticketId = await createSupportTicket(env.DB, userId, subject, category, message);
    if (ticketId > 0) {
      await addSupportTicketMessage(env.DB, ticketId, "USER", userId, message).catch(() => {});
    }
    return miniAppJson({ ok: true, ticketId }, 201);
  }

  // ── POST /api/miniapp/tickets/:id/reply ─────────────────────────────────
  const replyMatch = path.match(/^\/api\/miniapp\/tickets\/(\d+)\/reply$/);
  if (replyMatch) {
    if (method !== "POST") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "write");
    if (limited) return limited;

    const ticketId = Number.parseInt(replyMatch[1], 10);
    const ticket = await getSupportTicketById(env.DB, ticketId);
    if (!ticket || Number(ticket.user_id) !== userId) {
      return miniAppJson({ ok: false, error: "Ticket not found" }, 404);
    }

    const body = await readBoundedJson(request);
    if (!body) return miniAppJson({ ok: false, error: "Invalid JSON payload" }, 400);
    const message = sanitizeMultiline(body.message, 1000);
    if (message.length < 2) {
      return miniAppJson({ ok: false, error: "Reply message is too short." }, 400);
    }

    await addSupportTicketMessage(env.DB, ticketId, "USER", userId, message);
    if (String(ticket.status || "").toUpperCase() === "CLOSED") {
      await setSupportTicketStatus(env.DB, ticketId, "OPEN");
    }
    return miniAppJson({ ok: true, ticketId });
  }

  // ── POST /api/miniapp/preferences ───────────────────────────────────────
  if (path === "/api/miniapp/preferences") {
    if (method !== "POST") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceRateLimit(env, userId, "write");
    if (limited) return limited;

    const body = await readBoundedJson(request);
    if (!body) return miniAppJson({ ok: false, error: "Invalid JSON payload" }, 400);

    if (typeof body.language === "string" && ["si", "en", "ta"].includes(body.language)) {
      await setUserLanguage(env.DB, userId, body.language as "si" | "en" | "ta");
    }

    const existingSafety = await getSafetyPreferences(env.DB, userId).catch(() => null);
    const alreadySelfExcluded = Boolean(existingSafety?.self_excluded);
    const limits = getTransactionLimits(env);

    const patch: Parameters<typeof upsertSafetyPreferences>[2] = {};
    if (body.ageConfirmed === true) {
      patch.ageConfirmed = true;
      patch.ageConfirmedAt = existingSafety?.age_confirmed_at
        ? String(existingSafety.age_confirmed_at)
        : new Date().toISOString();
    }
    if (body.termsAccepted === true) {
      patch.termsAcceptedAt = existingSafety?.terms_accepted_at
        ? String(existingSafety.terms_accepted_at)
        : new Date().toISOString();
    }
    if (typeof body.notifyTransactions === "boolean") patch.notifyTransactions = body.notifyTransactions;
    if (typeof body.notifySupport === "boolean") patch.notifySupport = body.notifySupport;
    if (typeof body.notifySports === "boolean") patch.notifySports = body.notifySports;
    if (typeof body.promoOptIn === "boolean") {
      patch.promotionalMessages = alreadySelfExcluded ? false : body.promoOptIn;
    }

    // Personal responsible-gaming deposit limit (LKR)
    if (body.depositLimitLkr !== undefined) {
      if (body.depositLimitLkr === null || body.depositLimitLkr === "") {
        patch.depositLimitLkr = null;
      } else {
        const num = Number(body.depositLimitLkr);
        if (!Number.isFinite(num) || !Number.isInteger(num) || num < limits.min || num > limits.max) {
          return miniAppJson(
            {
              ok: false,
              code: "INVALID_DEPOSIT_LIMIT",
              error: `Deposit limit must be an integer between LKR ${limits.min.toLocaleString()} and LKR ${limits.max.toLocaleString()}.`,
            },
            400
          );
        }
        patch.depositLimitLkr = num;
      }
    }

    // Cooling-off breaks (24h or 7d); never shorten an already-active longer break
    if (body.coolingOffHours === 24 || body.coolingOffHours === 168) {
      const requestedUntilMs = Date.now() + body.coolingOffHours * 3600_000;
      const existingUntilMs = existingSafety?.cooling_off_until
        ? Date.parse(String(existingSafety.cooling_off_until))
        : NaN;
      const effectiveUntilMs =
        Number.isFinite(existingUntilMs) && existingUntilMs > requestedUntilMs
          ? existingUntilMs
          : requestedUntilMs;
      patch.coolingOffUntil = new Date(effectiveUntilMs).toISOString();
    }

    // Self-exclusion can only be activated here; lifting requires verified support review
    if (body.selfExcluded === true || alreadySelfExcluded) {
      if (body.selfExcluded === true) {
        patch.selfExcluded = true;
      }
      patch.promotionalMessages = false;
    }

    if (Object.keys(patch).length > 0) {
      await upsertSafetyPreferences(env.DB, userId, patch);
    }

    const updated = await getSafetyPreferences(env.DB, userId).catch(() => null);
    const restriction = await isUserRestrictedFromDeposits(env.DB, userId);

    return miniAppJson({
      ok: true,
      updatedAt: new Date().toISOString(),
      depositRestriction: restriction,
      safety: serializeSafety(updated),
    });
  }

  return miniAppJson({ ok: false, error: "Not found" }, 404);
}
