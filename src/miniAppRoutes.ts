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
} from "./db";
import { getPublicTips } from "./publicTips";
import { getTransactionLimits } from "./utils";

const MAX_MINIAPP_BODY_BYTES = 8 * 1024;
const MINIAPP_WRITE_LIMIT = 20;
const MINIAPP_WRITE_WINDOW_MS = 60_000;

function miniAppJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...securityHeaders(),
    },
  });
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
): Promise<{ ok: true; user: TelegramMiniAppUser } | { ok: false; response: Response }> {
  const initData = request.headers.get("X-Telegram-Init-Data") || "";
  const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN || "");
  if (!verified.ok) {
    return {
      ok: false,
      response: miniAppJson({ ok: false, error: verified.error }, 401),
    };
  }
  return { ok: true, user: verified.user };
}

async function enforceWriteRateLimit(env: Env, userId: number): Promise<Response | null> {
  if (!env.DB || typeof env.DB.prepare !== "function") return null;
  try {
    const [bucket] = await consumeRateLimitBuckets(
      env.DB,
      [{ key: `miniapp:write:${userId}`, limit: MINIAPP_WRITE_LIMIT, windowMs: MINIAPP_WRITE_WINDOW_MS }],
      Date.now()
    );
    if (bucket && !bucket.consumed) {
      return miniAppJson({ ok: false, error: "Too many requests. Please wait a moment." }, 429);
    }
  } catch {
    // Allow if rate-limit table is unavailable in minimal mocks
  }
  return null;
}

type MiniAppTicketCategory = "DEPOSIT" | "WITHDRAWAL" | "ACCOUNT" | "GENERAL" | "SAFETY";
const VALID_TICKET_CATEGORIES = new Set<MiniAppTicketCategory>(["DEPOSIT", "WITHDRAWAL", "ACCOUNT", "GENERAL", "SAFETY"]);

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

    // Ensure user exists in DB on first Mini App visit
    const existing = await getUser(env.DB, userId).catch(() => null);
    if (!existing) {
      await saveUser(env.DB, userId, user.username || null, user.first_name || null, null).catch(() => {});
    }

    const [transactions, safety, referralSummary, tickets, restriction] = await Promise.all([
      getUserTransactionsForMiniApp(env.DB, userId, 15).catch(() => []),
      getSafetyPreferences(env.DB, userId).catch(() => null),
      getUserReferralSummary(env.DB, userId).catch(() => ({ totalReferrals: 0, activeReferrals: 0, totalVolume: 0 })),
      getUserSupportTickets(env.DB, userId, 10).catch(() => []),
      isUserRestrictedFromDeposits(env.DB, userId).catch(() => ({ restricted: false as const })),
    ]);

    const botUsername = (env.BOT_USERNAME || "").trim().replace(/^@/, "");
    const limits = getTransactionLimits(env);
    const lang = existing?.language || (user.language_code === "en" || user.language_code === "ta" ? user.language_code : "si");

    return miniAppJson({
      ok: true,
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
      safety: {
        ageConfirmed: Boolean(safety?.age_confirmed),
        selfExcluded: Boolean(safety?.self_excluded),
        coolingOffUntil: safety?.cooling_off_until || null,
        notifyTransactions: safety ? Boolean(safety.notify_transactions) : true,
        notifySupport: safety ? Boolean(safety.notify_support) : true,
        notifySports: safety ? Boolean(safety.notify_sports) : true,
        promoOptIn: safety ? Boolean(safety.promotional_messages) : false,
      },
      referrals: {
        // Privacy-safe aggregates ONLY — never expose third-party names or amounts
        totalReferrals: referralSummary.totalReferrals,
        activeReferrals: referralSummary.activeReferrals,
        referralLink: botUsername ? `https://t.me/${botUsername}?start=ref${userId}` : null,
      },
      tickets: tickets.map((tk: Record<string, unknown>) => ({
        id: Number(tk.id),
        category: String(tk.category || "GENERAL"),
        subject: String(tk.subject || "Support"),
        status: String(tk.status || "OPEN").toUpperCase(),
        createdAt: String(tk.created_at || ""),
        updatedAt: tk.updated_at ? String(tk.updated_at) : null,
      })),
    });
  }

  // ── GET /api/miniapp/sports ─────────────────────────────────────────────
  if (path === "/api/miniapp/sports") {
    if (method !== "GET") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const payload = await getPublicTips(env, 12);
    return miniAppJson(payload);
  }

  // ── GET /api/miniapp/tickets/:id ────────────────────────────────────────
  const ticketMatch = path.match(/^\/api\/miniapp\/tickets\/(\d+)$/);
  if (ticketMatch) {
    if (method !== "GET") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const ticketId = Number.parseInt(ticketMatch[1], 10);
    const ticket = await getSupportTicketById(env.DB, ticketId);
    if (!ticket || Number(ticket.user_id) !== userId) {
      return miniAppJson({ ok: false, error: "Ticket not found" }, 404);
    }
    const messages = await getSupportTicketMessages(env.DB, ticketId, 30);
    return miniAppJson({
      ok: true,
      ticket: {
        id: Number(ticket.id),
        category: String(ticket.category || "GENERAL"),
        subject: String(ticket.subject || "Support"),
        status: String(ticket.status || "OPEN").toUpperCase(),
        createdAt: String(ticket.created_at || ""),
      },
      messages: messages.map((m: Record<string, unknown>) => ({
        id: Number(m.id),
        senderRole: String(m.sender_role || "USER").toUpperCase(),
        message: String(m.message || ""),
        createdAt: String(m.created_at || ""),
      })),
    });
  }

  // ── POST /api/miniapp/tickets ───────────────────────────────────────────
  if (path === "/api/miniapp/tickets") {
    if (method !== "POST") return miniAppJson({ ok: false, error: "Method Not Allowed" }, 405);
    const limited = await enforceWriteRateLimit(env, userId);
    if (limited) return limited;

    const body = await readBoundedJson(request);
    if (!body) return miniAppJson({ ok: false, error: "Invalid JSON payload" }, 400);

    const rawCategory = String(body.category || "GENERAL").trim().toUpperCase() as MiniAppTicketCategory;
    const category: MiniAppTicketCategory = VALID_TICKET_CATEGORIES.has(rawCategory) ? rawCategory : "GENERAL";
    const subject = String(body.subject || "").trim().slice(0, 120);
    const message = String(body.message || "").trim().slice(0, 1000);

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
    const limited = await enforceWriteRateLimit(env, userId);
    if (limited) return limited;

    const ticketId = Number.parseInt(replyMatch[1], 10);
    const ticket = await getSupportTicketById(env.DB, ticketId);
    if (!ticket || Number(ticket.user_id) !== userId) {
      return miniAppJson({ ok: false, error: "Ticket not found" }, 404);
    }

    const body = await readBoundedJson(request);
    if (!body) return miniAppJson({ ok: false, error: "Invalid JSON payload" }, 400);
    const message = String(body.message || "").trim().slice(0, 1000);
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
    const limited = await enforceWriteRateLimit(env, userId);
    if (limited) return limited;

    const body = await readBoundedJson(request);
    if (!body) return miniAppJson({ ok: false, error: "Invalid JSON payload" }, 400);

    if (typeof body.language === "string" && ["si", "en", "ta"].includes(body.language)) {
      await setUserLanguage(env.DB, userId, body.language as "si" | "en" | "ta");
    }

    const patch: Parameters<typeof upsertSafetyPreferences>[2] = {};
    if (body.ageConfirmed === true) {
      patch.ageConfirmed = true;
      patch.ageConfirmedAt = new Date().toISOString();
    }
    if (typeof body.notifyTransactions === "boolean") patch.notifyTransactions = body.notifyTransactions;
    if (typeof body.notifySupport === "boolean") patch.notifySupport = body.notifySupport;
    if (typeof body.notifySports === "boolean") patch.notifySports = body.notifySports;
    if (typeof body.promoOptIn === "boolean") patch.promotionalMessages = body.promoOptIn;

    if (body.coolingOffHours === 24 || body.coolingOffHours === 168) {
      patch.coolingOffUntil = new Date(Date.now() + body.coolingOffHours * 3600_000).toISOString();
    }
    // Self-exclusion can only be activated here; lifting requires support verification
    if (body.selfExcluded === true) {
      patch.selfExcluded = true;
      patch.promotionalMessages = false;
    }

    if (Object.keys(patch).length > 0) {
      await upsertSafetyPreferences(env.DB, userId, patch);
    }

    const updated = await getSafetyPreferences(env.DB, userId).catch(() => null);
    const restriction = await isUserRestrictedFromDeposits(env.DB, userId).catch(() => ({ restricted: false as const }));

    return miniAppJson({
      ok: true,
      depositRestriction: restriction,
      safety: {
        ageConfirmed: Boolean(updated?.age_confirmed),
        selfExcluded: Boolean(updated?.self_excluded),
        coolingOffUntil: updated?.cooling_off_until || null,
        notifyTransactions: updated ? Boolean(updated.notify_transactions) : true,
        notifySupport: updated ? Boolean(updated.notify_support) : true,
        notifySports: updated ? Boolean(updated.notify_sports) : true,
        promoOptIn: updated ? Boolean(updated.promotional_messages) : false,
      },
    });
  }

  return miniAppJson({ ok: false, error: "Not found" }, 404);
}
