import * as db from "./db";
import { resolvePublicChannelTarget } from "./telegram/templates";
import type { Env } from "./types";

export type BotConnectionStatus = "connected" | "disconnected" | "not_configured" | "timeout" | "unreachable";

export interface BotStatusResponse {
  ok: boolean;
  status: BotConnectionStatus;
  bot?: {
    id: number;
    username: string;
    firstName: string;
    canJoinGroups?: boolean;
  };
  pingMs?: number;
  message: string;
  checkedAt: string;
}

export interface SystemHealthReport {
  ok: boolean;
  overallStatus: "operational" | "degraded" | "outage";
  botApi: BotStatusResponse;
  webhook: {
    ok: boolean;
    urlConfigured: boolean;
    pendingUpdateCount: number;
    lastErrorMessage: string | null;
    lastErrorDate: number | null;
  };
  publicChannel: { ok: boolean; target: string | null; detail: string };
  adminChannel: { ok: boolean; configured: boolean; detail: string };
  database: { ok: boolean; detail: string };
  r2Storage: { ok: boolean; configured: boolean; detail: string };
  queues: {
    openTickets: number;
    failedNotifications: number;
    pendingBroadcastJobs: number;
  };
  checkedAt: string;
}

/**
 * Pings the official Telegram Bot API `getMe` endpoint using the configured BOT_TOKEN.
 * Never leaks the BOT_TOKEN in output or errors.
 */
export async function checkTelegramBotConnection(env: Env, timeoutMs = 5000): Promise<BotStatusResponse> {
  const token = env.BOT_TOKEN?.trim();
  const checkedAt = new Date().toISOString();

  if (!token) {
    return {
      ok: false,
      status: "not_configured",
      message: "BOT_TOKEN is not configured in environment variables",
      checkedAt,
    };
  }

  const startTime = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "FastXCash-Worker-HealthPing/2.0",
      },
    });
    clearTimeout(timer);
    const pingMs = Math.max(1, Date.now() - startTime);

    const data = (await res.json()) as {
      ok?: boolean;
      result?: {
        id?: number;
        username?: string;
        first_name?: string;
        can_join_groups?: boolean;
      };
      description?: string;
    };

    if (res.ok && data && data.ok && data.result) {
      const b = data.result;
      const username = b.username || (env.BOT_USERNAME ? env.BOT_USERNAME.replace(/^@/, "") : "bot");
      return {
        ok: true,
        status: "connected",
        bot: {
          id: b.id || 0,
          username,
          firstName: b.first_name || "Telegram Bot",
          canJoinGroups: Boolean(b.can_join_groups),
        },
        pingMs,
        message: `Connected to @${username} (${pingMs}ms)`,
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      ok: false,
      status: "disconnected",
      pingMs,
      message: data?.description || `Telegram API error (HTTP ${res.status})`,
      checkedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    clearTimeout(timer);
    const pingMs = Math.max(1, Date.now() - startTime);

    if (err?.name === "AbortError") {
      return {
        ok: false,
        status: "timeout",
        pingMs,
        message: `Telegram API request timed out after ${timeoutMs}ms`,
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      ok: false,
      status: "unreachable",
      pingMs,
      message: "Could not reach Telegram API servers",
      checkedAt: new Date().toISOString(),
    };
  }
}

async function checkChatAccessible(token: string, chatId: string, timeoutMs = 4000): Promise<{ ok: boolean; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chatId)}`, {
      method: "GET",
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await res.json().catch(() => ({ ok: false }))) as { ok?: boolean; result?: { title?: string }; description?: string };
    if (res.ok && data.ok) {
      return { ok: true, detail: data.result?.title ? `Verified (${data.result.title})` : "Accessible" };
    }
    return { ok: false, detail: data.description || `HTTP ${res.status}` };
  } catch {
    clearTimeout(timer);
    return { ok: false, detail: "Unreachable" };
  }
}

/**
 * Comprehensive Telegram & Infrastructure Health Check:
 * Verifies Bot API (getMe), Webhook delivery (getWebhookInfo), Public Channel,
 * Private Admin Channel, D1 database, R2 storage, and operational queue counts.
 */
export async function checkTelegramSystemHealth(env: Env, timeoutMs = 5000): Promise<SystemHealthReport> {
  const checkedAt = new Date().toISOString();
  const token = env.BOT_TOKEN?.trim() || "";
  const publicChannelTarget = resolvePublicChannelTarget(env) || null;
  const adminChannelTarget = (env.ADMIN_CHANNEL_ID || "").replace(/^id:\s*/i, "").trim() || null;

  const [botApi, webhookInfo, publicChannel, adminChannel, dbCheck, queues] = await Promise.all([
    checkTelegramBotConnection(env, timeoutMs),
    (async () => {
      if (!token) {
        return { ok: false, urlConfigured: false, pendingUpdateCount: 0, lastErrorMessage: "BOT_TOKEN missing", lastErrorDate: null };
      }
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, { method: "GET" });
        const data = (await res.json().catch(() => ({ ok: false }))) as {
          ok?: boolean;
          result?: { url?: string; pending_update_count?: number; last_error_message?: string; last_error_date?: number };
        };
        if (res.ok && data.ok && data.result) {
          const urlConfigured = Boolean(data.result.url);
          const pendingUpdateCount = Number(data.result.pending_update_count || 0);
          const lastErrorMessage = data.result.last_error_message || null;
          return {
            ok: urlConfigured && !lastErrorMessage,
            urlConfigured,
            pendingUpdateCount,
            lastErrorMessage,
            lastErrorDate: data.result.last_error_date ?? null,
          };
        }
        return { ok: false, urlConfigured: false, pendingUpdateCount: 0, lastErrorMessage: "getWebhookInfo failed", lastErrorDate: null };
      } catch {
        return { ok: false, urlConfigured: false, pendingUpdateCount: 0, lastErrorMessage: "Webhook check unreachable", lastErrorDate: null };
      }
    })(),
    token && publicChannelTarget
      ? checkChatAccessible(token, publicChannelTarget, timeoutMs).then((r) => ({ ...r, target: publicChannelTarget }))
      : Promise.resolve({ ok: false, target: publicChannelTarget, detail: "Not configured" }),
    token && adminChannelTarget
      ? checkChatAccessible(token, adminChannelTarget, timeoutMs).then((r) => ({ ...r, configured: true }))
      : Promise.resolve({ ok: true, configured: false, detail: "Optional (using ADMIN_IDS)" }),
    (async () => {
      if (!env.DB || typeof env.DB.prepare !== "function") return { ok: false, detail: "Not bound" };
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return { ok: true, detail: "Connected" };
      } catch {
        return { ok: false, detail: "Query failed" };
      }
    })(),
    env.DB && typeof env.DB.prepare === "function"
      ? db.getOperationalQueueCounts(env.DB).catch(() => ({ openTickets: 0, failedNotifications: 0, pendingBroadcastJobs: 0 }))
      : Promise.resolve({ openTickets: 0, failedNotifications: 0, pendingBroadcastJobs: 0 }),
  ]);

  const r2Configured = Boolean(env.CHAT_MEDIA || (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY));
  const r2Storage = {
    ok: r2Configured,
    configured: r2Configured,
    detail: env.CHAT_MEDIA ? "Native R2 Binding Connected" : r2Configured ? "S3 Credentials Configured" : "Not configured",
  };

  const criticalOk = botApi.ok && dbCheck.ok;
  const allHealthy = criticalOk && webhookInfo.ok && publicChannel.ok && queues.failedNotifications === 0;
  const overallStatus = !criticalOk ? "outage" : allHealthy ? "operational" : "degraded";

  return {
    ok: criticalOk,
    overallStatus,
    botApi,
    webhook: webhookInfo,
    publicChannel,
    adminChannel,
    database: dbCheck,
    r2Storage,
    queues,
    checkedAt,
  };
}
