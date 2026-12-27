import { Bot } from "grammy";
import { getContactConfig } from "./config";
import type { Env } from "./types";
import type { MyContext } from "./bot/context";
import { createMainMenu } from "./bot/keyboards";
import { registerMiddleware } from "./bot/middleware";
import { registerOnboarding } from "./bot/onboarding";
import { createTipsViews } from "./bot/tipsViews";
import { createTransactions } from "./bot/transactions";
import { registerCommands } from "./bot/commands";
import { registerAdminCommands } from "./bot/adminCommands";
import { registerCallbacks } from "./bot/callbacks";
import { registerMessages } from "./bot/messages";
import { registerErrorHandler } from "./bot/errors";

export { executionContextStorage, type MyContext } from "./bot/context";
export { getPaymentMethodInstructions } from "./bot/payments";

function parseAdminIds(raw: string): Set<number> {
  return new Set(
    raw
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !isNaN(n))
  );
}

export const telegramResilienceTransformer: Parameters<Bot<MyContext>["api"]["config"]["use"]>[0] = async (
  prev,
  method,
  payload,
  signal
) => {
  const handleFailure = async (errCode: number, desc: string, retryAfterSec?: number) => {
    if (errCode === 429) {
      const retryAfter = Number(retryAfterSec || 1);
      const waitMs = Math.max(50, Math.min(retryAfter, 5) * 1000);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      return await prev(method, payload, signal);
    }

    if (errCode === 400 && desc.includes("parse entities") && payload && typeof payload === "object" && "parse_mode" in payload) {
      const plainPayload = { ...(payload as Record<string, unknown>) };
      delete plainPayload.parse_mode;
      return await prev(method, plainPayload as typeof payload, signal);
    }

    if (errCode === 403 || desc.includes("bot was blocked by the user")) {
      console.warn(`[Telegram Delivery 403] ${method}: ${desc || "Forbidden"}`);
    }

    return null;
  };

  try {
    const res = await prev(method, payload, signal);
    if (res && !res.ok) {
      const errRes = res as { ok: false; error_code?: number; description?: string; parameters?: { retry_after?: number } };
      const recovered = await handleFailure(
        Number(errRes.error_code),
        String(errRes.description || "").toLowerCase(),
        errRes.parameters?.retry_after
      );
      if (recovered) return recovered;
    }
    return res;
  } catch (err: any) {
    const recovered = await handleFailure(
      Number(err?.error_code),
      String(err?.description || err?.message || "").toLowerCase(),
      err?.parameters?.retry_after
    );
    if (recovered) return recovered;
    throw err;
  }
};

export function createBot(env: Env) {
  const bot = new Bot<MyContext>(env.BOT_TOKEN);

  // Resilience transformer: plain-text fallback on entity parse errors, bounded 429 retry, and 403 logging.
  bot.api.config.use(telegramResilienceTransformer);

  const config = getContactConfig(env);
  const adminIds = parseAdminIds(env.ADMIN_IDS || "");
  const mainMenu = createMainMenu(env, adminIds, config);
  const runtime = { bot, env, adminIds, config, mainMenu };
  const views = createTipsViews(runtime);
  const transactions = createTransactions(runtime);

  // Register guards before commands and keep the generic message handler last.
  const rateLimiter = registerMiddleware(runtime);
  registerOnboarding(runtime);
  registerCommands(runtime, views, transactions);
  registerAdminCommands(runtime);
  registerCallbacks(runtime, views, transactions, rateLimiter);
  registerMessages(runtime, transactions);
  registerErrorHandler(runtime);
  return bot;
}
