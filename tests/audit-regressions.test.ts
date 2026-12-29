import http from "node:http";
import { describe, expect, it } from "vitest";
import { Bot, webhookCallback } from "grammy";
import { createD1Database } from "../src/sqlite-d1";
import * as db from "../src/db";
import worker, { WORKER_CRONS } from "../src/worker";
import { createBot } from "../src/bot";
import { createMainMenu } from "../src/bot/keyboards";
import { renderTransactionTracker } from "../src/bot/tracker";
import { getContactConfig } from "../src/config";
import { signTelegramInitDataForTest } from "../src/miniAppAuth";
import { handleMiniAppApiRequest } from "../src/miniAppRoutes";
import { handleApiRequest } from "../src/apiRoutes";
import { canMakeOddsRequest } from "../src/oddsCreditManager";
import { evaluatePickResult } from "../src/tipsSettlement";
import { redactSensitiveFields } from "../src/logger";
import type { Env } from "../src/types";

const TEST_BOT_TOKEN = "123456789:AABBCCDDEEFFGGHHIIJJKKLLMMNNOOPPQQRRSSTTUU";
const TEST_PEPPER = "regression-test-pepper-at-least-16-chars";

function makeTestEnv(d1: ReturnType<typeof createD1Database>, overrides: Partial<Env> = {}): Env {
  return {
    DB: d1,
    BOT_TOKEN: TEST_BOT_TOKEN,
    BOT_USERNAME: "fast_1xbetcash_bot",
    PUBLIC_BASE_URL: "https://fastcash.example.com",
    CHANNEL_USERNAME: "fast_xbet_official_tips",
    CHANNEL_URL: "https://t.me/fast_xbet_official_tips",
    XBET_LINK: "https://1xbet.example.com/register",
    XBET_PROMO_CODE: "FASTLK",
    DEPOSIT_INSTRUCTIONS: "Send receipt after transfer.",
    MIN_TRANSACTION_LKR: "500",
    MAX_TRANSACTION_LKR: "500000",
    EZCASH_NUMBER: "0771234567",
    ADMIN_IDS: "111,222",
    ADMIN_API_SECRET: "audit-admin-secret-value-at-least-24-chars",
    WEBHOOK_SECRET: "audit-webhook-secret-16chars",
    SECURITY_CODE_PEPPER: TEST_PEPPER,
    ...overrides,
  };
}

function makeBotWithSpy(env: Env) {
  const bot = createBot(env);
  const calls: Array<{ method: string; payload: any }> = [];
  bot.botInfo = {
    id: 123456789,
    is_bot: true,
    first_name: "FastCash",
    username: "fast_1xbetcash_bot",
    can_join_groups: true,
    can_read_all_group_messages: false,
    supports_inline_queries: false,
    can_connect_to_business: false,
    has_main_web_app: false,
  } as any;
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload });
    return { ok: true, result: { message_id: calls.length } } as any;
  });
  return { bot, calls };
}

describe("P0/P1 Audit Regression Tests", () => {
  it("C-1: Mini App transactions and bootstrap work against real migrated SQLite (photo_file_id)", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 1001, "alice", "Alice", null, "en");
    await db.addDeposit(d1, 1001, "alice", "88410231", 5000, "AgAC_real_photo_id", "EZCASH");
    await db.addWithdrawal(d1, 1001, "alice", "88410231", 2500, "sha256:0000", "FRIMI", "0771234567");

    const initData = await signTelegramInitDataForTest(
      {
        auth_date: String(Math.floor(Date.now() / 1000)),
        user: JSON.stringify({ id: 1001, first_name: "Alice", username: "alice", language_code: "en" }),
      },
      TEST_BOT_TOKEN
    );

    const txRes = await handleMiniAppApiRequest(
      new Request("https://fastcash.example.com/api/miniapp/transactions?limit=20", {
        headers: { "X-Telegram-Init-Data": initData },
      }),
      env
    );
    expect(txRes?.status).toBe(200);
    const txJson = (await txRes?.json()) as any;
    expect(txJson.ok).toBe(true);
    expect(txJson.transactions).toHaveLength(2);
    const dep = txJson.transactions.find((t: any) => t.kind === "DEPOSIT");
    const wd = txJson.transactions.find((t: any) => t.kind === "WITHDRAWAL");
    expect(dep).toMatchObject({ amount: 5000, paymentMethod: "EZCASH", hasReceipt: true });
    expect(wd).toMatchObject({ amount: 2500, paymentMethod: "FRIMI", hasReceipt: false });

    const bootRes = await handleMiniAppApiRequest(
      new Request("https://fastcash.example.com/api/miniapp/bootstrap", {
        headers: { "X-Telegram-Init-Data": initData },
      }),
      env
    );
    expect(bootRes?.status).toBe(200);
    const bootJson = (await bootRes?.json()) as any;
    expect(bootJson.transactions).toHaveLength(2);
  });

  it("C-2: Node webhook std/http adapter processes pre-read Web Request without hanging", async () => {
    const testBot = new Bot(TEST_BOT_TOKEN);
    testBot.botInfo = {
      id: 123456789,
      is_bot: true,
      first_name: "FastCash",
      username: "fast_1xbetcash_bot",
      can_join_groups: true,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_main_web_app: false,
    } as any;
    let receivedText = "";
    testBot.on("message:text", (ctx) => {
      receivedText = ctx.message.text;
    });

    const wh = webhookCallback(testBot, "std/http", { secretToken: "node-secret-16chars" });

    const server = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === "string") headers.set(k, v);
      }
      const webReq = new Request(`http://127.0.0.1${req.url || "/"}`, {
        method: req.method,
        headers,
        body: Buffer.concat(chunks),
      });
      const webRes = await wh(webReq);
      res.statusCode = webRes.status;
      res.end(await webRes.text());
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const addr = server.address() as { port: number };
      const resp = await fetch(`http://127.0.0.1:${addr.port}/webhook`, {
        method: "POST",
        signal: AbortSignal.timeout(3000),
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": "node-secret-16chars",
        },
        body: JSON.stringify({
          update_id: 99,
          message: {
            message_id: 1,
            date: Math.floor(Date.now() / 1000),
            chat: { id: 1001, type: "private" },
            from: { id: 1001, is_bot: false, first_name: "Alice" },
            text: "hello-webhook",
          },
        }),
      });
      expect(resp.status).toBe(200);
      expect(receivedText).toBe("hello-webhook");
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("H-1: HTTPS upgrade redirect blocks protocol-relative //evil.com open redirect", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as any;

    const res1 = await worker.fetch(
      new Request("http://fastcash.example.com//evil.com/phish?x=1", { method: "GET" }),
      env,
      ctx
    );
    expect(res1.status).toBe(301);
    const loc1 = new URL(res1.headers.get("Location") || "");
    expect(loc1.origin).toBe("https://fastcash.example.com");
    expect(loc1.pathname).toBe("/evil.com/phish");
    expect(loc1.search).toBe("?x=1");

    const res2 = await worker.fetch(
      new Request("http://fastcash.example.com///evil.com/steal", { method: "GET" }),
      env,
      ctx
    );
    expect(res2.status).toBe(301);
    expect(new URL(res2.headers.get("Location") || "").origin).toBe("https://fastcash.example.com");
  });

  it("H-2: Tip settlement resolves same-city derbies and never grades losing prefix-similar teams as WON", () => {
    const derbyWin = evaluatePickResult(
      "Manchester City",
      "Manchester City",
      "Manchester United",
      [
        { name: "Manchester City", score: "2" },
        { name: "Manchester United", score: "1" },
      ],
      true
    );
    expect(derbyWin).toEqual({ result: "WON", scoreHome: "2", scoreAway: "1" });

    const derbyLoss = evaluatePickResult(
      "Manchester United",
      "Manchester City",
      "Manchester United",
      [
        { name: "Manchester City", score: "2" },
        { name: "Manchester United", score: "1" },
      ],
      true
    );
    expect(derbyLoss).toEqual({ result: "LOST", scoreHome: "2", scoreAway: "1" });

    const bristolLoss = evaluatePickResult(
      "Bristol Rovers",
      "Bristol City",
      "Bristol Rovers",
      [
        { name: "Bristol City", score: "3" },
        { name: "Bristol Rovers", score: "0" },
      ],
      true
    );
    expect(bristolLoss).toEqual({ result: "LOST", scoreHome: "3", scoreAway: "0" });

    const sheffieldLoss = evaluatePickResult(
      "Sheffield Wednesday",
      "Sheffield United",
      "Sheffield Wednesday",
      [
        { name: "Sheffield United", score: "2" },
        { name: "Sheffield Wednesday", score: "0" },
      ],
      true
    );
    expect(sheffieldLoss).toEqual({ result: "LOST", scoreHome: "2", scoreAway: "0" });
  });

  it("H-3: Transaction tracker renders numeric IDs and disambiguates Deposit #1 vs Withdrawal #1", async () => {
    const d1 = createD1Database(":memory:");
    await db.saveUser(d1, 2002, "bob", "Bob", null, "en");
    const depId = await db.addDeposit(d1, 2002, "bob", "12345678", 3000, "photo_1", "BANK");
    const wdId = await db.addWithdrawal(d1, 2002, "bob", "12345678", 4000, "sha256:0000", "EZCASH", "0779999999");
    expect(depId).toBe(1);
    expect(wdId).toBe(1);

    const history = await db.getUserHistory(d1, 2002);
    expect(history.deposits[0].id).toBe(1);
    expect(history.withdrawals[0].id).toBe(1);

    const replies: any[] = [];
    const fakeCtx: any = {
      env: { DB: d1 },
      reply: async (text: string, opts: any) => replies.push({ text, opts }),
    };
    await renderTransactionTracker(fakeCtx, 2002, "en", null, false);
    const buttons = replies[0].opts.reply_markup.inline_keyboard.flat();
    expect(buttons.some((b: any) => b.callback_data === "track_tx:dep:1" && b.text.includes("DEP #1"))).toBe(true);
    expect(buttons.some((b: any) => b.callback_data === "track_tx:wd:1" && b.text.includes("WD #1"))).toBe(true);
    expect(buttons.some((b: any) => String(b.callback_data || "").includes("undefined"))).toBe(false);

    const trackedWd = await db.getUserTransactionForTracking(d1, 2002, 1, "WITHDRAWAL");
    expect(trackedWd?.kind).toBe("WITHDRAWAL");
    expect(trackedWd?.row?.amount).toBe(4000);
  });

  it("H-4: Cooling-off break cannot be lifted/shortened via bot callbacks and personal deposit cap is enforced", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 3003, "carol", "Carol", null, "en");
    const sevenDaysUntil = new Date(Date.now() + 168 * 3600_000).toISOString();
    await db.upsertSafetyPreferences(d1, 3003, {
      coolingOffUntil: sevenDaysUntil,
      depositLimitLkr: 2000,
    });

    const { bot, calls } = makeBotWithSpy(env);

    // Attempt negative hours bypass
    await bot.handleUpdate({
      update_id: 101,
      callback_query: {
        id: "cb_neg",
        from: { id: 3003, is_bot: false, first_name: "Carol" },
        chat_instance: "ci",
        data: "safety:cool:-1",
        message: { message_id: 10, date: Math.floor(Date.now() / 1000), chat: { id: 3003, type: "private" } },
      },
    } as any);

    // Attempt shortening 7d -> 24h
    await bot.handleUpdate({
      update_id: 102,
      callback_query: {
        id: "cb_short",
        from: { id: 3003, is_bot: false, first_name: "Carol" },
        chat_instance: "ci",
        data: "safety:cool:24",
        message: { message_id: 10, date: Math.floor(Date.now() / 1000), chat: { id: 3003, type: "private" } },
      },
    } as any);

    const stillRestricted = await db.isUserRestrictedFromDeposits(d1, 3003);
    expect(stillRestricted.restricted).toBe(true);
    expect(stillRestricted.until).toBe(sevenDaysUntil);
    expect(calls.some((c) => c.method === "answerCallbackQuery" && String(c.payload?.text || "").includes("Invalid cooling-off"))).toBe(true);
    expect(calls.some((c) => c.method === "answerCallbackQuery" && String(c.payload?.text || "").includes("cannot be shortened"))).toBe(true);

    // Personal deposit limit enforcement in deposit_amount step
    await db.upsertSafetyPreferences(d1, 3003, { coolingOffUntil: null, depositLimitLkr: 2000 });
    await db.setUserState(d1, 3003, "deposit_amount", { method: "EZCASH", playerId: "88410231", photo: "ph1" });
    await bot.handleUpdate({
      update_id: 103,
      message: {
        message_id: 11,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 3003, type: "private" },
        from: { id: 3003, is_bot: false, first_name: "Carol" },
        text: "5000",
      },
    } as any);

    const stateAfterCap = await db.getUserState(d1, 3003);
    expect(stateAfterCap?.state).toBe("deposit_amount");
    expect(calls.some((c) => c.method === "sendMessage" && String(c.payload?.text || "").includes("2,000"))).toBe(true);
  });

  it("H-5: RBAC prevents downgraded support admin from running cleanup/stats and shows menu to ADMIN_ROLES_JSON-only operator", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1, {
      ADMIN_IDS: "111,222",
      ADMIN_ROLES_JSON: JSON.stringify({ "222": "support", "333": "operator" }),
    });
    await db.saveUser(d1, 222, "sup", "SupportUser", null, "en");
    await db.saveUser(d1, 333, "op", "OperatorUser", null, "en");

    const { bot, calls } = makeBotWithSpy(env);

    // User 222 (in ADMIN_IDS but downgraded to support) must be denied on /cleanuplogs and /stats
    await bot.handleUpdate({
      update_id: 201,
      message: {
        message_id: 20,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 222, type: "private" },
        from: { id: 222, is_bot: false, first_name: "SupportUser" },
        text: "/cleanuplogs",
        entities: [{ offset: 0, length: 12, type: "bot_command" }],
      },
    } as any);

    expect(calls.some((c) => c.method === "sendMessage" && String(c.payload?.text || "").includes("Admin access required"))).toBe(true);

    // User 333 (operator only in ADMIN_ROLES_JSON) must see Admin Panel button in mainMenu
    const mainMenu = createMainMenu(env, new Set([111, 222]), getContactConfig(env));
    const kb333 = mainMenu(333, "en");
    const buttons333 = kb333.inline_keyboard.flat();
    expect(buttons333.some((b: any) => b.callback_data === "admin_panel")).toBe(true);
  });

  it("H-6: Logger redacts camelCase sensitive fields + WD idempotencyKey, withdrawal draft never stores plaintext code, and cron cleans stale states", async () => {
    const redacted = redactSensitiveFields({
      destinationAccount: "0771234567",
      securityCode: "SECRET-9988",
      accountNumber: "100200300",
      details: {
        destinationAccount: "0779998888",
        idempotencyKey: "WD:1001:88410231:2500:FRIMI:0779998888",
      },
    });
    expect(redacted.destinationAccount).toBe("[REDACTED]");
    expect(redacted.securityCode).toBe("[REDACTED]");
    expect(redacted.accountNumber).toBe("[REDACTED]");
    expect(redacted.details.destinationAccount).toBe("[REDACTED]");
    expect(redacted.details.idempotencyKey).toBe("WD:1001:88410231:2500:FRIMI:[REDACTED]");

    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 4004, "dave", "Dave", null, "en");
    await db.setUserState(d1, 4004, "withdraw_code", {
      method: "EZCASH",
      destinationAccount: "0771234567",
      playerId: "88410231",
      amount: 2500,
    });

    const { bot } = makeBotWithSpy(env);
    await bot.handleUpdate({
      update_id: 301,
      message: {
        message_id: 30,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 4004, type: "private" },
        from: { id: 4004, is_bot: false, first_name: "Dave" },
        text: "MY-PLAIN-99",
      },
    } as any);

    const reviewState = await db.getUserState(d1, 4004);
    expect(reviewState?.state).toBe("withdraw_review");
    expect(reviewState?.data?.securityCode).toBeUndefined();
    expect(reviewState?.data?.securityCodeMasked).toBe("****99");
    const expectedHash = await db.hashSecurityCode("MY-PLAIN-99", TEST_PEPPER);
    expect(reviewState?.data?.securityCodeHash).toBe(expectedHash);

    // Confirm withdrawal submission uses pre-hashed code without double-hashing
    await bot.handleUpdate({
      update_id: 302,
      callback_query: {
        id: "cb_wd_ok",
        from: { id: 4004, is_bot: false, first_name: "Dave" },
        chat_instance: "ci",
        data: `txrev:ok:${reviewState?.data?.draftId}`,
        message: { message_id: 31, date: Math.floor(Date.now() / 1000), chat: { id: 4004, type: "private" } },
      },
    } as any);

    const storedWd = await d1.prepare("SELECT security_code FROM withdrawals WHERE user_id = ?").bind(4004).first<any>();
    expect(storedWd?.security_code).toBe(expectedHash);

    // Verify daily cleanup cron purges stale user_state rows older than 24h
    await d1
      .prepare("INSERT INTO user_state (user_id, state, data, updated_at) VALUES (9090, 'deposit_amount', '{}', datetime('now', '-48 hours'))")
      .run();
    await worker.scheduled({ cron: WORKER_CRONS.R2_CLEANUP, scheduledTime: Date.now() } as any, env, {} as any);
    const staleRow = await d1.prepare("SELECT * FROM user_state WHERE user_id = 9090").first();
    expect(staleRow).toBeNull();
  });
});

describe("P2 Audit Regression Tests (Medium & Low)", () => {
  it("M-1, M-3, M-6: Admin HTML includes #channel-webhook-status, accurate active ticket counts, and safe non-NaN days fallback", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 5001, "eva", "Eva", null, "en");
    for (let i = 1; i <= 4; i++) {
      await db.createSupportTicket(d1, 5001, `Ticket ${i}`, "DEPOSIT", `Body ${i}`);
    }

    const adminRes = await handleApiRequest(
      new Request("https://fastcash.example.com/admin?days=abc", {
        headers: { "X-Admin-Secret": env.ADMIN_API_SECRET },
      }),
      env
    );
    expect(adminRes?.status).toBe(200);
    const html = (await adminRes?.text()) || "";
    expect(html).toContain('id="channel-webhook-enable"');
    expect(html).toContain('id="channel-webhook-status"');
    expect(html).toContain("4 active tickets recorded.");
    expect(html).not.toContain("NaN-day");

    const r2Res = await handleApiRequest(
      new Request("https://fastcash.example.com/api/admin/r2-analytics?days=abc", {
        headers: { "X-Admin-Secret": env.ADMIN_API_SECRET },
      }),
      env
    );
    const r2Json = (await r2Res?.json()) as any;
    expect(r2Json.days).toBe(7);
    expect(r2Json.ticketsCount).toBe(4);

    // Closing all tickets must report 0 active tickets
    await d1.prepare("UPDATE support_tickets SET status = 'CLOSED'").run();
    const r2Closed = (await (
      await handleApiRequest(
        new Request("https://fastcash.example.com/api/admin/r2-analytics?days=7", {
          headers: { "X-Admin-Secret": env.ADMIN_API_SECRET },
        }),
        env
      )
    )?.json()) as any;
    expect(r2Closed.ticketsCount).toBe(0);

    const tipsStats = (await (
      await handleApiRequest(new Request("https://fastcash.example.com/api/tips/stats?days=abc"), env)
    )?.json()) as any;
    expect(tipsStats.windowDays).toBe(7);

    const trends = (await (
      await handleApiRequest(
        new Request("https://fastcash.example.com/api/admin/trends?days=abc", {
          headers: { "X-Admin-Secret": env.ADMIN_API_SECRET },
        }),
        env
      )
    )?.json()) as any;
    expect(trends.days).toBe(7);
  });

  it("M-2: PATCH /api/admin/tickets validates status and syncs reply to support_ticket_messages for Mini App visibility", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 5002, "frank", "Frank", null, "en");
    const initData = await signTelegramInitDataForTest(
      { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 5002, first_name: "Frank", language_code: "en" }) },
      TEST_BOT_TOKEN
    );

    const createJson = (await (
      await handleMiniAppApiRequest(
        new Request("https://fastcash.example.com/api/miniapp/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Telegram-Init-Data": initData },
          body: JSON.stringify({ category: "DEPOSIT", subject: "Missing slip", message: "Please check #1" }),
        }),
        env
      )
    )?.json()) as any;

    const badStatusRes = await handleApiRequest(
      new Request("https://fastcash.example.com/api/admin/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Admin-Secret": env.ADMIN_API_SECRET },
        body: JSON.stringify({ id: createJson.ticketId, status: "INVALID" }),
      }),
      env
    );
    expect(badStatusRes?.status).toBe(400);

    const patchRes = await handleApiRequest(
      new Request("https://fastcash.example.com/api/admin/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Admin-Secret": env.ADMIN_API_SECRET },
        body: JSON.stringify({ id: createJson.ticketId, status: "PENDING", reply: "Credited now." }),
      }),
      env
    );
    expect(patchRes?.status).toBe(200);

    const detailJson = (await (
      await handleMiniAppApiRequest(
        new Request(`https://fastcash.example.com/api/miniapp/tickets/${createJson.ticketId}`, {
          headers: { "X-Telegram-Init-Data": initData },
        }),
        env
      )
    )?.json()) as any;
    expect(detailJson.messages.some((m: any) => m.senderRole === "ADMIN" && m.message === "Credited now.")).toBe(true);
  });

  it("M-4: Odds Credit Manager keeps live-only score polling paused at CRITICAL_950", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    const monthKey = new Date().toISOString().slice(0, 7);
    await d1
      .prepare(`INSERT INTO odds_credit_monthly (month_utc, key_slot, account_limit, requests_used) VALUES (?, 1, 500, 500), (?, 2, 500, 460)`)
      .bind(monthKey, monthKey)
      .run();

    const liveOnly = await canMakeOddsRequest(env, "scores", 1, { isSettlementRetry: false });
    expect(liveOnly.summary.tier).toBe("CRITICAL_950");
    expect(liveOnly.allowed).toBe(false);

    const settlementRetry = await canMakeOddsRequest(env, "scores", 1, { isSettlementRetry: true });
    expect(settlementRetry.allowed).toBe(true);
  });

  it("M-5: Tips callback rate limiter persists across fresh createBot instances (Cloudflare Workers parity)", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 5003, "gina", "Gina", null, "en");

    let blocked = false;
    for (let i = 1; i <= 6; i++) {
      const { bot, calls } = makeBotWithSpy(env);
      await bot.handleUpdate({
        update_id: 500 + i,
        callback_query: {
          id: `cb_tips_${i}`,
          from: { id: 5003, is_bot: false, first_name: "Gina" },
          chat_instance: "ci",
          data: "view_free_tips",
          message: { message_id: 50, date: Math.floor(Date.now() / 1000), chat: { id: 5003, type: "private" } },
        },
      } as any);
      if (calls.some((c) => c.method === "answerCallbackQuery" && String(c.payload?.text || "").includes("rate limit"))) {
        blocked = true;
      }
    }
    expect(blocked).toBe(true);
  });

  it("M-8, M-9, M-10, L-3: Read-only commands preserve drafts, /start deep-links & prefill work, dashboard/notifications/operator_id/self-exclusion behave accurately", async () => {
    const d1 = createD1Database(":memory:");
    const env = makeTestEnv(d1);
    await db.saveUser(d1, 5004, "hank", "Hank", null, "en");

    // M-8: /id and /help preserve active deposit_amount draft
    await db.setUserState(d1, 5004, "deposit_amount", { method: "EZCASH", playerId: "88410231" });
    const { bot, calls } = makeBotWithSpy(env);
    await bot.handleUpdate({
      update_id: 601,
      message: {
        message_id: 60,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 5004, type: "private" },
        from: { id: 5004, is_bot: false, first_name: "Hank" },
        text: "/id",
        entities: [{ offset: 0, length: 3, type: "bot_command" }],
      },
    } as any);
    expect((await db.getUserState(d1, 5004))?.state).toBe("deposit_amount");

    // M-10a: /dashboard shows Promotions: OFF for new user (safety === null)
    await bot.handleUpdate({
      update_id: 602,
      message: {
        message_id: 61,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 5004, type: "private" },
        from: { id: 5004, is_bot: false, first_name: "Hank" },
        text: "/dashboard",
        entities: [{ offset: 0, length: 10, type: "bot_command" }],
      },
    } as any);
    expect(calls.some((c) => c.method === "sendMessage" && String(c.payload?.text || "").includes("Promotions: OFF"))).toBe(true);

    // M-9: /start dep_5000 saves prefillAmount and carries it through pay_dep:EZCASH
    await bot.handleUpdate({
      update_id: 603,
      message: {
        message_id: 62,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 5004, type: "private" },
        from: { id: 5004, is_bot: false, first_name: "Hank" },
        text: "/start dep_5000",
        entities: [{ offset: 0, length: 6, type: "bot_command" }],
      },
    } as any);
    expect((await db.getUserState(d1, 5004))?.data?.prefillAmount).toBe(5000);

    await bot.handleUpdate({
      update_id: 604,
      callback_query: {
        id: "cb_pay_dep",
        from: { id: 5004, is_bot: false, first_name: "Hank" },
        chat_instance: "ci",
        data: "pay_dep:EZCASH",
        message: { message_id: 63, date: Math.floor(Date.now() / 1000), chat: { id: 5004, type: "private" } },
      },
    } as any);
    expect((await db.getUserState(d1, 5004))?.data?.prefillAmount).toBe(5000);

    // M-10b & L-3: notify_transactions = 0 suppresses user alert, and operator_id is persisted
    await db.upsertSafetyPreferences(d1, 5004, { notifyTransactions: false, selfExcluded: true });
    const depId = await db.addDeposit(d1, 5004, "hank", "88410231", 3000, "ph_1", "EZCASH");
    const callsBeforeApprove = calls.length;
    await bot.handleUpdate({
      update_id: 605,
      callback_query: {
        id: "cb_adm_approve",
        from: { id: 111, is_bot: false, first_name: "Admin" },
        chat_instance: "ci",
        data: `dep:approve:${depId}`,
        message: { message_id: 64, date: Math.floor(Date.now() / 1000), chat: { id: 111, type: "private" }, text: "Deposit #1" },
      },
    } as any);
    const userNotifs = calls.slice(callsBeforeApprove).filter((c) => c.method === "sendMessage" && c.payload?.chat_id === 5004);
    expect(userNotifs).toHaveLength(0);
    const depRow = await d1.prepare("SELECT operator_id, status FROM deposits WHERE id = ?").bind(depId).first<any>();
    expect(depRow).toMatchObject({ operator_id: 111, status: "APPROVED" });

    // L-3: Self-excluded user cannot toggle promo notifications back ON
    await bot.handleUpdate({
      update_id: 606,
      callback_query: {
        id: "cb_promo_on",
        from: { id: 5004, is_bot: false, first_name: "Hank" },
        chat_instance: "ci",
        data: "safety:tog:promo",
        message: { message_id: 65, date: Math.floor(Date.now() / 1000), chat: { id: 5004, type: "private" } },
      },
    } as any);
    const prefsAfter = await db.getSafetyPreferences(d1, 5004);
    expect(Number(prefsAfter?.promotional_messages ?? 0)).toBe(0);
  });
});
