import { describe, expect, it } from "vitest";
import {
  miniAppPageSecurityHeaders,
  signTelegramInitDataForTest,
  verifyTelegramInitData,
} from "../src/miniAppAuth";
import { handleMiniAppApiRequest } from "../src/miniAppRoutes";
import { renderMiniAppPage } from "../src/miniAppPage";
import { createMainMenu } from "../src/bot/keyboards";
import { getContactConfig } from "../src/config";
import type { D1Database, Env } from "../src/types";

const TEST_BOT_TOKEN = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11";

function createMiniAppMockDb() {
  const users = new Map<number, any>();
  const safety = new Map<number, any>();
  const tickets: any[] = [];
  const ticketMessages: any[] = [];
  const deposits: any[] = [
    {
      id: 101,
      user_id: 777,
      amount: 250000,
      payment_method: "BOC",
      status: "PENDING",
      receipt_file_id: "file_rcpt_1",
      rejection_reason: null,
      created_at: "2026-12-28 10:15:00",
      updated_at: null,
      deleted_at: null,
    },
  ];
  let nextTicketId = 1;
  let nextMsgId = 1;

  const db = {
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return {
            async first<T = any>(): Promise<T | null> {
              if (sql.includes("INSERT INTO support_tickets")) {
                const id = nextTicketId++;
                tickets.push({
                  id,
                  user_id: args[0],
                  subject: args[1],
                  category: args[2],
                  message: args[3],
                  status: "OPEN",
                  created_at: "2026-12-28 11:00:00",
                });
                return { id } as unknown as T;
              }
              if (sql.includes("FROM users WHERE user_id = ?")) {
                return (users.get(args[0]) ?? null) as T;
              }
              if (sql.includes("FROM user_safety_preferences WHERE user_id = ?")) {
                return (safety.get(args[0]) ?? null) as T;
              }
              if (sql.includes("FROM referrals")) {
                return { total_referrals: 4, active_referrals: 2, total_volume_cents: 950000 } as unknown as T;
              }
              if (sql.includes("FROM support_tickets WHERE id = ?")) {
                return (tickets.find((tk) => tk.id === args[0]) ?? null) as T;
              }
              if (sql.includes("FROM rate_limits")) {
                return null;
              }
              return null;
            },
            async all<T = any>(): Promise<{ results: T[] }> {
              if (sql.includes("FROM deposits")) {
                return { results: deposits.filter((d) => d.user_id === args[0]) as T[] };
              }
              if (sql.includes("FROM withdrawals")) {
                return { results: [] };
              }
              if (sql.includes("FROM support_tickets WHERE user_id = ?")) {
                return { results: tickets.filter((tk) => tk.user_id === args[0]) as T[] };
              }
              if (sql.includes("FROM support_ticket_messages WHERE ticket_id = ?")) {
                return { results: ticketMessages.filter((m) => m.ticket_id === args[0]) as T[] };
              }
              return { results: [] };
            },
            async run() {
              if (sql.includes("INSERT INTO users")) {
                users.set(args[0], {
                  user_id: args[0],
                  username: args[1],
                  first_name: args[2],
                  language: "si",
                });
                return { success: true, meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE users SET language = ?")) {
                const u = users.get(args[1]) || { user_id: args[1] };
                u.language = args[0];
                users.set(args[1], u);
                return { success: true, meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO user_safety_preferences")) {
                safety.set(args[0], {
                  user_id: args[0],
                  age_confirmed: args[1],
                  promotional_messages: args[2],
                  self_excluded: args[3],
                  deposit_limit_lkr: args[4] ?? null,
                  onboarding_completed: args[5] ?? 0,
                  age_confirmed_at: args[6] ?? null,
                  terms_accepted_at: args[7] ?? null,
                  cooling_off_until: args[8] ?? null,
                  notify_transactions: args[9] ?? 1,
                  notify_support: args[10] ?? 1,
                  notify_sports: args[11] ?? 1,
                });
                return { success: true, meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO support_tickets")) {
                const id = nextTicketId++;
                tickets.push({
                  id,
                  user_id: args[0],
                  subject: args[1],
                  category: args[2],
                  message: args[3],
                  status: "OPEN",
                  created_at: "2026-12-28 11:00:00",
                });
                return { success: true, meta: { last_row_id: id, changes: 1 } };
              }
              if (sql.includes("INSERT INTO support_ticket_messages")) {
                const id = nextMsgId++;
                ticketMessages.push({
                  id,
                  ticket_id: args[0],
                  sender_role: args[1],
                  sender_id: args[2],
                  message: args[3],
                  created_at: "2026-12-28 11:01:00",
                });
                return { success: true, meta: { last_row_id: id, changes: 1 } };
              }
              if (sql.includes("UPDATE support_tickets SET status")) {
                const tk = tickets.find((t) => t.id === args[1]);
                if (tk) tk.status = args[0];
                return { success: true, meta: { changes: tk ? 1 : 0 } };
              }
              return { success: true, meta: { changes: 1 } };
            },
          };
        },
      };
    },
  };

  return db as unknown as D1Database;
}

describe("Phase 5 — Telegram Mini App Auth & CSP", () => {
  it("verifies validly signed Telegram initData", async () => {
    const now = 1_735_000_000;
    const initData = await signTelegramInitDataForTest(
      {
        auth_date: String(now - 60),
        query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
        user: JSON.stringify({ id: 777, first_name: "Kasun", username: "kasun_lk", language_code: "si" }),
      },
      TEST_BOT_TOKEN
    );
    const res = await verifyTelegramInitData(initData, TEST_BOT_TOKEN, { nowSeconds: now });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.user.id).toBe(777);
      expect(res.user.first_name).toBe("Kasun");
    }
  });

  it("rejects tampered signature, wrong bot token, and expired auth_date", async () => {
    const now = 1_735_000_000;
    const valid = await signTelegramInitDataForTest(
      {
        auth_date: String(now - 30),
        user: JSON.stringify({ id: 777 }),
      },
      TEST_BOT_TOKEN
    );

    // Tampered user ID
    const tampered = valid.replace("777", "888");
    expect((await verifyTelegramInitData(tampered, TEST_BOT_TOKEN, { nowSeconds: now })).ok).toBe(false);

    // Wrong token
    expect((await verifyTelegramInitData(valid, "999999:WRONG_TOKEN", { nowSeconds: now })).ok).toBe(false);

    // Expired (> 24h)
    const expired = await signTelegramInitDataForTest(
      {
        auth_date: String(now - 90_000),
        user: JSON.stringify({ id: 777 }),
      },
      TEST_BOT_TOKEN
    );
    expect((await verifyTelegramInitData(expired, TEST_BOT_TOKEN, { nowSeconds: now })).ok).toBe(false);
  });

  it("sets Mini App CSP allowing Telegram WebApp script and Telegram Web frame-ancestors", () => {
    const headers = miniAppPageSecurityHeaders("abc123nonce", true);
    expect(headers["X-Frame-Options"]).toBeUndefined();
    expect(headers["Content-Security-Policy"]).toContain("script-src 'nonce-abc123nonce' https://telegram.org");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors https://web.telegram.org");
  });

  it("renders self-contained FAST X CASH Mini App HTML with nonce", () => {
    const env = { BOT_USERNAME: "fast_1xbetcash_bot", CHANNEL_URL: "https://t.me/fast_xbet_official_tips" } as Env;
    const html = renderMiniAppPage(env, "testnonce999");
    expect(html).toContain("FAST X CASH");
    expect(html).toContain('src="https://telegram.org/js/telegram-web-app.js" nonce="testnonce999"');
    expect(html).toContain('<style nonce="testnonce999">');
    expect(html).toContain('<script nonce="testnonce999">');
  });
});

describe("Phase 5 — Telegram Mini App Authenticated APIs & Bot Integration", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: createMiniAppMockDb() } as unknown as Env;
    const req = new Request("https://example.workers.dev/api/miniapp/bootstrap");
    const res = await handleMiniAppApiRequest(req, env);
    expect(res?.status).toBe(401);
  });

  it("serves bootstrap with privacy-safe referrals, real transactions, and default-off promos", async () => {
    const env = {
      BOT_TOKEN: TEST_BOT_TOKEN,
      BOT_USERNAME: "fast_1xbetcash_bot",
      MIN_TRANSACTION_LKR: "1000",
      MAX_TRANSACTION_LKR: "500000",
      DB: createMiniAppMockDb(),
    } as unknown as Env;

    const initData = await signTelegramInitDataForTest(
      {
        auth_date: String(Math.floor(Date.now() / 1000) - 10),
        user: JSON.stringify({ id: 777, first_name: "Kasun" }),
      },
      TEST_BOT_TOKEN
    );

    const req = new Request("https://example.workers.dev/api/miniapp/bootstrap", {
      headers: { "X-Telegram-Init-Data": initData },
    });
    const res = await handleMiniAppApiRequest(req, env);
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.user.id).toBe(777);
    expect(body.transactions).toHaveLength(1);
    expect(body.transactions[0].id).toBe(101);
    expect(body.transactions[0].amount).toBe(2500);
    expect(body.safety.promoOptIn).toBe(false);
    expect(body.referrals.totalReferrals).toBe(4);
    expect(body.referrals.referralLink).toBe("https://t.me/fast_1xbetcash_bot?start=ref777");
    expect(body.referrals.totalVolume).toBeUndefined();
  });

  it("supports creating, viewing, and replying to owned tickets while blocking cross-user access", async () => {
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: createMiniAppMockDb() } as unknown as Env;
    const nowSec = Math.floor(Date.now() / 1000) - 5;
    const user777Init = await signTelegramInitDataForTest(
      { auth_date: String(nowSec), user: JSON.stringify({ id: 777 }) },
      TEST_BOT_TOKEN
    );
    const user999Init = await signTelegramInitDataForTest(
      { auth_date: String(nowSec), user: JSON.stringify({ id: 999 }) },
      TEST_BOT_TOKEN
    );

    // Create ticket as user 777
    const createRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": user777Init, "Content-Type": "application/json" },
        body: JSON.stringify({ category: "DEPOSIT", subject: "Deposit #101", message: "Checking status" }),
      }),
      env
    );
    expect(createRes?.status).toBe(201);
    const created = (await createRes!.json()) as any;
    expect(created.ticketId).toBe(1);

    // Cross-user access denied (404)
    const crossRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets/1", {
        headers: { "X-Telegram-Init-Data": user999Init },
      }),
      env
    );
    expect(crossRes?.status).toBe(404);

    // Owner reply succeeds
    const replyRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets/1/reply", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": user777Init, "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Uploaded receipt already" }),
      }),
      env
    );
    expect(replyRes?.status).toBe(200);

    // Owner thread contains both messages
    const threadRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets/1", {
        headers: { "X-Telegram-Init-Data": user777Init },
      }),
      env
    );
    const thread = (await threadRes!.json()) as any;
    expect(thread.messages).toHaveLength(2);
  });

  it("updates safety preferences and enforces irreversible self-exclusion", async () => {
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: createMiniAppMockDb() } as unknown as Env;
    const initData = await signTelegramInitDataForTest(
      { auth_date: String(Math.floor(Date.now() / 1000) - 5), user: JSON.stringify({ id: 777 }) },
      TEST_BOT_TOKEN
    );

    const res = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/preferences", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData, "Content-Type": "application/json" },
        body: JSON.stringify({ ageConfirmed: true, selfExcluded: true, promoOptIn: true }),
      }),
      env
    );
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as any;
    expect(body.safety.ageConfirmed).toBe(true);
    expect(body.safety.selfExcluded).toBe(true);
    expect(body.safety.promoOptIn).toBe(false); // self-exclusion forces promo OFF
  });

  it("includes web_app Mini App launcher button in Main Menu when PUBLIC_BASE_URL is HTTPS", () => {
    const env = {
      PUBLIC_BASE_URL: "https://xbet-telegram-bot.lakmal-gamage.workers.dev",
      CHANNEL_URL: "https://t.me/fast_xbet_official_tips",
    } as Env;
    const mainMenu = createMainMenu(env, new Set<number>(), getContactConfig(env));
    const kb = mainMenu(777, "en");
    const buttons = kb.inline_keyboard.flat();
    const webAppBtn = buttons.find((b: any) => b.web_app?.url);
    expect(webAppBtn).toBeDefined();
    expect((webAppBtn as any).web_app.url).toBe("https://xbet-telegram-bot.lakmal-gamage.workers.dev/miniapp");
  });
});
