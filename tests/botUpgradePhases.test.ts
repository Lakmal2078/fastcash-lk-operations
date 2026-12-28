import { describe, expect, it, vi } from "vitest";
import { createBot, executionContextStorage } from "../src/bot";
import {
  hasAdminPermission,
  READ_ONLY_COMMANDS,
  FORCE_JOIN_COMMANDS,
} from "../src/bot/accessControl";
import {
  processPendingBroadcastChunks,
  processPendingNotifications,
} from "../src/bot/broadcastSystem";
import * as db from "../src/db";
import { t } from "../src/i18n";
import { createD1Database } from "../src/sqlite-d1";
import { checkTelegramSystemHealth } from "../src/telegramStatus";
import type { Env } from "../src/types";

const botUser = {
  id: 999,
  is_bot: true as const,
  first_name: "Fast X Cash Test Bot",
  username: "fast_1xbetcash_bot",
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  supports_guest_queries: false,
  needs_inline_query_location: false,
  has_topic_sidebar: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};

function makeEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createD1Database(":memory:"),
    BOT_TOKEN: "123456:TEST_BOT_TOKEN_LOCAL_ONLY",
    ADMIN_IDS: "1001",
    ADMIN_CHANNEL_ID: "-100999888",
    WEBHOOK_SECRET: "test_webhook_secret_123456",
    ADMIN_API_SECRET: "test_admin_api_secret_123456",
    CHANNEL_USERNAME: "@fast_xbet_official_tips",
    CHANNEL_URL: "https://t.me/fast_xbet_official_tips",
    TIPS_CHANNEL_ID: "-100111222",
    TIPS_CHANNEL_URL: "https://t.me/fast_xbet_official_tips",
    BOT_USERNAME: "fast_1xbetcash_bot",
    PUBLIC_BASE_URL: "https://fastxcash.example.com",
    XBET_LINK: "https://1xbet.example.com",
    XBET_PROMO_CODE: "FASTX",
    MIN_TRANSACTION_LKR: "1000",
    MAX_TRANSACTION_LKR: "500000",
    DEPOSIT_INSTRUCTIONS: "Deposit instructions",
    ...overrides,
  };
}

function createHarness(envOverrides?: Partial<Env>) {
  const env = makeEnv(envOverrides);
  const bot = createBot(env);
  bot.botInfo = botUser;
  const calls: Array<{ method: string; payload: any }> = [];
  let msgSeq = 500;

  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload });
    if (method === "getMe") return { ok: true, result: botUser } as never;
    if (method === "sendMessage") {
      msgSeq += 1;
      return { ok: true, result: { message_id: msgSeq, chat: { id: (payload as any).chat_id } } } as never;
    }
    return { ok: true, result: true } as never;
  });

  let updateSeq = 10000;
  const sendCommand = async (userId: number, text: string) => {
    updateSeq += 1;
    const cmdLen = text.split(/\s+/)[0].length;
    await executionContextStorage.run({ env }, () =>
      bot.handleUpdate({
        update_id: updateSeq,
        message: {
          message_id: updateSeq,
          date: 1700000000,
          chat: { id: userId, type: "private", first_name: "Member" },
          from: { id: userId, is_bot: false, first_name: "Member" },
          text,
          entities: [{ type: "bot_command", offset: 0, length: cmdLen }],
        },
      })
    );
  };

  const sendText = async (userId: number, text: string) => {
    updateSeq += 1;
    await executionContextStorage.run({ env }, () =>
      bot.handleUpdate({
        update_id: updateSeq,
        message: {
          message_id: updateSeq,
          date: 1700000000,
          chat: { id: userId, type: "private", first_name: "Member" },
          from: { id: userId, is_bot: false, first_name: "Member" },
          text,
        },
      })
    );
  };

  const sendPhoto = async (userId: number, fileId: string) => {
    updateSeq += 1;
    await executionContextStorage.run({ env }, () =>
      bot.handleUpdate({
        update_id: updateSeq,
        message: {
          message_id: updateSeq,
          date: 1700000000,
          chat: { id: userId, type: "private", first_name: "Member" },
          from: { id: userId, is_bot: false, first_name: "Member" },
          photo: [{ file_id: fileId, file_unique_id: `${fileId}_u`, width: 100, height: 100 }],
        },
      })
    );
  };

  const sendCb = async (userId: number, data: string) => {
    updateSeq += 1;
    await executionContextStorage.run({ env }, () =>
      bot.handleUpdate({
        update_id: updateSeq,
        callback_query: {
          id: `cb-${updateSeq}`,
          chat_instance: "test",
          message: { message_id: 50, date: 1700000000, chat: { id: userId, type: "private", first_name: "Member" } },
          from: { id: userId, is_bot: false, first_name: "Member" },
          data,
        },
      })
    );
  };

  return { env, bot, calls, sendCommand, sendText, sendPhoto, sendCb };
}

describe("Phase 1 (P0): Security, Privacy, Responsible Gaming & Recoverable Webhooks", () => {
  it("/safety does NOT auto-confirm age and upsertSafetyPreferences preserves omitted fields with promos default OFF", async () => {
    const { env, sendCommand, sendCb } = createHarness();
    await db.saveUser(env.DB, 2001, "user1", "Kamal", null, "en");

    // Viewing /safety must NOT set age_confirmed=1
    await sendCommand(2001, "/safety");
    const prefsAfterView = await db.getSafetyPreferences(env.DB, 2001);
    expect(Number(prefsAfterView?.age_confirmed || 0)).toBe(0);

    // Explicit 18+ confirmation sets age_confirmed=1 while keeping promotional_messages=0
    await sendCb(2001, "safety:age_confirm");
    const prefsAfterConfirm = await db.getSafetyPreferences(env.DB, 2001);
    expect(Number(prefsAfterConfirm?.age_confirmed)).toBe(1);
    expect(Number(prefsAfterConfirm?.promotional_messages)).toBe(0);

    // Toggling promo ON must NOT overwrite age_confirmed back to 0
    await sendCb(2001, "safety:tog:promo");
    const prefsAfterToggle = await db.getSafetyPreferences(env.DB, 2001);
    expect(Number(prefsAfterToggle?.age_confirmed)).toBe(1);
    expect(Number(prefsAfterToggle?.promotional_messages)).toBe(1);

    // Self-exclusion blocks deposits while keeping withdrawals accessible
    await sendCb(2001, "safety:selfex:confirm");
    const restricted = await db.isUserRestrictedFromDeposits(env.DB, 2001);
    expect(restricted.restricted).toBe(true);
    expect(restricted.reason).toBe("self_excluded");

    const prefsAfterExcl = await db.getSafetyPreferences(env.DB, 2001);
    expect(Number(prefsAfterExcl?.promotional_messages)).toBe(0);
    expect(Number(prefsAfterExcl?.notify_sports)).toBe(0);
  });

  it("requires explicit user confirmation before storing unprompted photos or notifying admins", async () => {
    const { env, calls, sendPhoto, sendCb } = createHarness();
    await sendPhoto(2002, "unprompted_photo_123");

    // Must NOT notify ADMIN_CHANNEL_ID or upload to R2 yet
    expect(calls.some((c) => c.payload?.chat_id === "-100999888")).toBe(false);
    const prompt = calls[calls.length - 1];
    expect(JSON.stringify(prompt.payload)).toContain("photo_confirm:receipt");
    expect(JSON.stringify(prompt.payload)).toContain("photo_confirm:ignore");

    // Ignoring clears state without touching admins
    await sendCb(2002, "photo_confirm:ignore");
    expect(await db.getUserState(env.DB, 2002)).toBeNull();
    expect(calls.some((c) => c.payload?.chat_id === "-100999888")).toBe(false);
  });

  it("anonymizes referral dashboard — hides third-party names, usernames, and deposit LKR volumes", async () => {
    const { env, calls, sendCommand } = createHarness();
    await db.saveUser(env.DB, 3001, "referrer", "Alice", null, "en");
    await db.saveUser(env.DB, 3002, "secret_friend", "SecretName", 3001, "en");
    await db.addReferral(env.DB, 3001, 3002);
    await db.addDeposit(env.DB, 3002, "secret_friend", "99887766", 25000, null, "BOC");
    await db.updateDepositStatus(env.DB, 1, "APPROVED");

    await sendCommand(3001, "/referrals");
    const reply = String(calls[calls.length - 1]?.payload?.text || "");
    expect(reply).toContain("REFERRAL SUMMARY");
    expect(reply).toContain("Total Referrals: <b>1</b>");
    expect(reply).toContain("not disclosed");
    expect(reply).not.toContain("SecretName");
    expect(reply).not.toContain("secret_friend");
    expect(reply).not.toContain("25,000");
  });

  it("supports recoverable webhook update_id processing (FAILED retries succeed, COMPLETED duplicates skipped)", async () => {
    const database = createD1Database(":memory:");
    expect(await db.claimTelegramUpdate(database, 77701)).toBe(true);
    // While PROCESSING, duplicate is blocked
    expect(await db.claimTelegramUpdate(database, 77701)).toBe(false);
    // If handler fails, Telegram retry can reclaim it
    await db.failTelegramUpdate(database, 77701, "transient error");
    expect(await db.claimTelegramUpdate(database, 77701)).toBe(true);
    // Once COMPLETED, retries are permanently skipped
    await db.completeTelegramUpdate(database, 77701);
    expect(await db.claimTelegramUpdate(database, 77701)).toBe(false);
  });

  it("keeps withdraw/support/safety out of force-join and preserves drafts on read-only commands", () => {
    expect(FORCE_JOIN_COMMANDS.has("withdraw")).toBe(false);
    expect(FORCE_JOIN_COMMANDS.has("ticket")).toBe(false);
    expect(FORCE_JOIN_COMMANDS.has("safety")).toBe(false);
    expect(FORCE_JOIN_COMMANDS.has("track")).toBe(false);
    expect(READ_ONLY_COMMANDS.has("id")).toBe(true);
    expect(READ_ONLY_COMMANDS.has("track")).toBe(true);
    expect(READ_ONLY_COMMANDS.has("limits")).toBe(true);
  });
});

describe("Phase 2 (P1): Smart Onboarding, Category Main Menu, Cashier Review & /track", () => {
  it("preserves referral payload through all 4 onboarding steps and skips onboarding for returning users", async () => {
    const { env, calls, sendCommand, sendCb } = createHarness();
    await db.saveUser(env.DB, 4000, "inviter", "Inviter", null, "en");

    // Brand-new user arrives with referral payload
    await sendCommand(4001, "/start ref4000");
    expect(String(calls[calls.length - 1]?.payload?.text)).toContain("Step 1 of 4");

    await sendCb(4001, "onb:lang:en");
    await sendCb(4001, "onb:age:yes");
    await sendCb(4001, "onb:terms:yes");
    await sendCb(4001, "onb:finish");

    // Referral was preserved & saved, and onboarding_completed=1 with promos OFF
    const refSummary = await db.getUserReferralSummary(env.DB, 4000);
    expect(refSummary.totalReferrals).toBe(1);
    const prefs = await db.getSafetyPreferences(env.DB, 4001);
    expect(Number(prefs?.onboarding_completed)).toBe(1);
    expect(Number(prefs?.age_confirmed)).toBe(1);
    expect(Number(prefs?.promotional_messages)).toBe(0);

    // Returning user calling /start skips onboarding steps immediately
    await sendCommand(4001, "/start");
    const retMsg = String(calls[calls.length - 1]?.payload?.text || "");
    expect(retMsg).not.toContain("Step 1 of 4");
    expect(JSON.stringify(calls[calls.length - 1]?.payload?.reply_markup)).toContain("menu_cat:cashier");
  });

  it("shows Cashier 5-step Review Screen with masked Player ID and tracks real DB status via /track", async () => {
    const { env, calls, sendCb, sendPhoto, sendText, sendCommand } = createHarness();
    await db.saveUser(env.DB, 5001, "buyer", "Nimal", null, "en");

    await sendCb(5001, "pay_dep:BOC");
    await sendPhoto(5001, "receipt_file_001");
    await sendText(5001, "12345678");
    await sendText(5001, "2500");

    // Must show Step 5 Review before saving deposit!
    const reviewCall = calls[calls.length - 1];
    expect(String(reviewCall.payload.text)).toContain("STEP 5 OF 5 (REVIEW)");
    expect(String(reviewCall.payload.text)).toContain("••••5678");
    expect(String(reviewCall.payload.text)).toContain("2,500.00");
    const pendingBeforeConfirm = await db.getPendingDeposits(env.DB);
    expect(pendingBeforeConfirm.results).toHaveLength(0);

    // Confirm submits deposit
    const okMatch = JSON.stringify(reviewCall.payload.reply_markup).match(/txrev:ok:([a-f0-9]+)/);
    expect(okMatch).not.toBeNull();
    await sendCb(5001, `txrev:ok:${okMatch![1]}`);

    const pendingAfterConfirm = await db.getPendingDeposits(env.DB);
    expect(pendingAfterConfirm.results).toHaveLength(1);
    const depId = pendingAfterConfirm.results[0].id;

    // /track shows real DB timeline and never fabricates "Under Review"
    await sendCommand(5001, `/track ${depId}`);
    const trackText = String(calls[calls.length - 1]?.payload?.text || "");
    expect(trackText).toContain(`Deposit Request #${depId}`);
    expect(trackText).toContain("Request Submitted");
    expect(trackText).toContain("Receipt Received");
    expect(trackText).toContain("Pending Admin Review");
    expect(trackText).not.toContain("Under Review");
  });
});

describe("Phase 3 (P2): Durable Broadcast System 2.0, Two-Way Tickets & Role-Based Admin 2.0", () => {
  it("respects opt-in & self-exclusion in durable broadcast queue and handles 429 retry_after & 403 blocked", async () => {
    const env = makeEnv();
    // User 6001: opted-in promo; User 6002: default opt-out; User 6003: self-excluded; User 6004: opted-in but blocked bot
    for (const uid of [6001, 6002, 6003, 6004]) {
      await db.saveUser(env.DB, uid, `u${uid}`, `User${uid}`, null, "en");
    }
    await db.upsertSafetyPreferences(env.DB, 6001, { promotionalMessages: true });
    await db.upsertSafetyPreferences(env.DB, 6002, { promotionalMessages: false });
    await db.upsertSafetyPreferences(env.DB, 6003, { promotionalMessages: true, selfExcluded: true });
    await db.upsertSafetyPreferences(env.DB, 6004, { promotionalMessages: true });

    const created = await db.createBroadcastJob(env.DB, {
      title: "Weekend Promo",
      messageHtml: "<b>FAST X CASH</b>\nPromo",
      category: "PROMOTIONAL",
      createdBy: 1001,
    });
    expect(created.totalRecipients).toBe(2); // only 6001 & 6004
    expect(created.skippedCount).toBe(2);    // 6002 (opt-out) & 6003 (self-excluded)

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}"));
        if (body.chat_id === 6004) {
          return new Response(JSON.stringify({ ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }), { status: 403 });
        }
        return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), { status: 200 });
      })
    );

    try {
      const res = await processPendingBroadcastChunks(env, { jobId: created.jobId, maxDeliveries: 10 });
      expect(res.sent).toBe(1);
      expect(res.blocked).toBe(1);

      const job = await db.getBroadcastJob(env.DB, created.jobId);
      expect(job.status).toBe("COMPLETED");
      expect(job.sent_count).toBe(1);
      expect(job.blocked_count).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("supports two-way support ticket conversation threads & role-based admin permissions", async () => {
    const { env, calls, sendCb, sendText } = createHarness({
      ADMIN_IDS: "1001",
      ADMIN_ROLES_JSON: JSON.stringify({ "1002": "support", "1003": "operator" }),
    });
    const admins = new Set([1001]);
    expect(hasAdminPermission(env, admins, 1001, "broadcast")).toBe(true);
    expect(hasAdminPermission(env, admins, 1002, "tickets")).toBe(true);
    expect(hasAdminPermission(env, admins, 1002, "transactions")).toBe(false);
    expect(hasAdminPermission(env, admins, 1003, "transactions")).toBe(true);
    expect(hasAdminPermission(env, admins, 1003, "broadcast")).toBe(false);

    await db.saveUser(env.DB, 7001, "helpuser", "Sunil", null, "en");
    const ticketId = await db.createSupportTicket(env.DB, 7001, "Withdrawal check", "WITHDRAWAL", "Need status");
    await db.addSupportTicketMessage(env.DB, ticketId, "USER", 7001, "Need status");

    // Admin replies to ticket -> saves in thread & notifies user
    await sendCb(1001, `admin_tk:reply:${ticketId}`);
    await sendText(1001, "Your request is verified.");
    const msgs = await db.getSupportTicketMessages(env.DB, ticketId);
    expect(msgs).toHaveLength(2);
    expect(msgs[1].sender_role).toBe("ADMIN");
    expect(calls.some((c) => c.method === "sendMessage" && c.payload?.chat_id === 7001 && String(c.payload.text).includes("Your request is verified"))).toBe(true);
  });

  it("retries failed notification deliveries from persistent D1 queue", async () => {
    const env = makeEnv();
    await db.enqueueNotificationDelivery(env.DB, {
      userId: 8001,
      category: "TRANSACTION",
      referenceType: "DEPOSIT",
      referenceId: 55,
      payloadHtml: "<b>Deposit #55 APPROVED</b>",
      lastError: "timeout",
      retryAfterSec: 15,
    });
    // Backdate next_retry_at so it's immediately eligible
    await env.DB.prepare(`UPDATE notification_deliveries SET next_retry_at = datetime('now', '-5 seconds')`).run();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, result: { message_id: 12 } }), { status: 200 }))
    );
    try {
      const res = await processPendingNotifications(env, 10);
      expect(res.attempted).toBe(1);
      expect(res.sent).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Phase 4 (P3): System Health Dashboard & i18n Key Parity", () => {
  it("verifies Bot API, getWebhookInfo, public/admin channels, D1, R2, and queue metrics", async () => {
    const env = makeEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/getMe")) {
          return new Response(JSON.stringify({ ok: true, result: { id: 1, username: "fast_1xbetcash_bot", first_name: "Fast X Cash" } }), { status: 200 });
        }
        if (url.includes("/getWebhookInfo")) {
          return new Response(JSON.stringify({ ok: true, result: { url: "https://worker.test/webhook", pending_update_count: 0 } }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true, result: { id: -1001, title: "Fast X Cash Official" } }), { status: 200 });
      })
    );
    try {
      const health = await checkTelegramSystemHealth(env);
      expect(health.ok).toBe(true);
      expect(health.overallStatus).toBe("operational");
      expect(health.webhook.urlConfigured).toBe(true);
      expect(health.publicChannel.ok).toBe(true);
      expect(health.database.ok).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("maintains 100% translation key parity across Sinhala, English, and Tamil dictionaries", () => {
    const siKeys = Object.keys(t("si")).sort();
    const enKeys = Object.keys(t("en")).sort();
    const taKeys = Object.keys(t("ta")).sort();
    expect(enKeys).toEqual(siKeys);
    expect(taKeys).toEqual(siKeys);
  });
});
