import { describe, expect, it } from "vitest";
import {
  miniAppPageSecurityHeaders,
  signTelegramInitDataForTest,
  verifyTelegramInitData,
} from "../src/miniAppAuth";
import { handleMiniAppApiRequest } from "../src/miniAppRoutes";
import { renderMiniAppPage } from "../src/miniAppPage";
import { MINI_APP_I18N } from "../src/miniAppI18n";
import { createMainMenu } from "../src/bot/keyboards";
import { getContactConfig } from "../src/config";
import worker from "../src/worker";
import brandIdentity from "../src/brandIdentity.json";
import type { D1Database, Env } from "../src/types";

const TEST_BOT_TOKEN = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11";

interface MiniAppMockDbControls {
  db: D1Database;
  deposits: any[];
  withdrawals: any[];
  tickets: any[];
  rateLimitCounts: Map<string, number>;
}

function createMiniAppMockDb(options?: { simulateRateLimitExhausted?: boolean }): MiniAppMockDbControls {
  const users = new Map<number, any>();
  const safety = new Map<number, any>();
  const tickets: any[] = [];
  const ticketMessages: any[] = [];
  const rateLimitCounts = new Map<string, number>();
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
    {
      id: 100,
      user_id: 777,
      amount: 500000,
      payment_method: "eZ Cash",
      status: "APPROVED",
      receipt_file_id: "file_rcpt_0",
      rejection_reason: null,
      created_at: "2026-12-27 14:30:00",
      updated_at: "2026-12-27 14:35:00",
      deleted_at: null,
    },
  ];
  const withdrawals: any[] = [
    {
      id: 201,
      user_id: 777,
      amount: 150000,
      payment_method: "FriMi",
      status: "REJECTED",
      rejection_reason: "Incorrect wallet number",
      created_at: "2026-12-26 09:00:00",
      updated_at: "2026-12-26 09:20:00",
      deleted_at: null,
    },
  ];
  let nextTicketId = 1;
  let nextMsgId = 1;

  const db = {
    async batch(statements: any[]) {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.run());
      }
      return results;
    },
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
              if (sql.includes("FROM rate_limit_events")) {
                const count = options?.simulateRateLimitExhausted ? 999 : (rateLimitCounts.get(String(args[0])) || 0);
                return { count } as unknown as T;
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
                return { results: withdrawals.filter((w) => w.user_id === args[0]) as T[] };
              }
              if (sql.includes("FROM support_tickets WHERE user_id = ?")) {
                return { results: tickets.filter((tk) => tk.user_id === args[0]) as T[] };
              }
              if (sql.includes("FROM support_ticket_messages WHERE ticket_id = ?")) {
                return { results: ticketMessages.filter((m) => m.ticket_id === args[0]) as T[] };
              }
              if (sql.includes("FROM rate_limit_buckets")) {
                const key = String(args[0]);
                const count = options?.simulateRateLimitExhausted ? 999 : (rateLimitCounts.get(key) || 1);
                return { results: [{ bucket_key: key, count, reset_at: Date.now() + 60_000 }] as T[] };
              }
              return { results: [] };
            },
            async run() {
              if (sql.includes("UPDATE rate_limit_buckets")) {
                return { success: true, meta: { changes: options?.simulateRateLimitExhausted ? 0 : 1 } };
              }
              if (sql.includes("INSERT OR IGNORE INTO rate_limit_buckets")) {
                return { success: true, meta: { changes: 1 } };
              }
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
                  notify_sports: args[11] ?? 0,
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

  return { db: db as unknown as D1Database, deposits, withdrawals, tickets, rateLimitCounts };
}

describe("Telegram Mini App — Auth & Security Headers", () => {
  it("verifies validly signed Telegram initData and preserves start_param", async () => {
    const now = 1_735_000_000;
    const initData = await signTelegramInitDataForTest(
      {
        auth_date: String(now - 60),
        query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
        start_param: "cashier",
        user: JSON.stringify({ id: 777, first_name: "Kasun", username: "kasun_lk", language_code: "si" }),
      },
      TEST_BOT_TOKEN
    );
    const res = await verifyTelegramInitData(initData, TEST_BOT_TOKEN, { nowSeconds: now });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.user.id).toBe(777);
      expect(res.user.first_name).toBe("Kasun");
      expect(res.startParam).toBe("cashier");
    }
  });

  it("rejects tampered signature, wrong token, expired/future/non-numeric auth_date, and oversized payloads", async () => {
    const now = 1_735_000_000;
    const valid = await signTelegramInitDataForTest(
      {
        auth_date: String(now - 30),
        user: JSON.stringify({ id: 777 }),
      },
      TEST_BOT_TOKEN
    );

    const tampered = valid.replace("777", "888");
    const tamperedRes = await verifyTelegramInitData(tampered, TEST_BOT_TOKEN, { nowSeconds: now });
    expect(tamperedRes.ok).toBe(false);

    const wrongTokenRes = await verifyTelegramInitData(valid, "999999:WRONG_TOKEN", { nowSeconds: now });
    expect(wrongTokenRes.ok).toBe(false);

    const expired = await signTelegramInitDataForTest(
      {
        auth_date: String(now - 90_000),
        user: JSON.stringify({ id: 777 }),
      },
      TEST_BOT_TOKEN
    );
    const expiredRes = await verifyTelegramInitData(expired, TEST_BOT_TOKEN, { nowSeconds: now });
    expect(expiredRes.ok).toBe(false);
    if (!expiredRes.ok) expect(expiredRes.code).toBe("SESSION_EXPIRED");

    const future = await signTelegramInitDataForTest(
      {
        auth_date: String(now + 600),
        user: JSON.stringify({ id: 777 }),
      },
      TEST_BOT_TOKEN
    );
    expect((await verifyTelegramInitData(future, TEST_BOT_TOKEN, { nowSeconds: now })).ok).toBe(false);

    const malformedDate = await signTelegramInitDataForTest(
      {
        auth_date: `${now}abc`,
        user: JSON.stringify({ id: 777 }),
      },
      TEST_BOT_TOKEN
    );
    expect((await verifyTelegramInitData(malformedDate, TEST_BOT_TOKEN, { nowSeconds: now })).ok).toBe(false);

    const oversized = "a=".repeat(2500);
    const oversizedRes = await verifyTelegramInitData(oversized, TEST_BOT_TOKEN, { nowSeconds: now });
    expect(oversizedRes.ok).toBe(false);
    if (!oversizedRes.ok) expect(oversizedRes.code).toBe("MALFORMED");
  });

  it("sets strict Mini App CSP without unsafe-inline style attributes and restricts frame-ancestors", () => {
    const headers = miniAppPageSecurityHeaders("abc123nonce", true);
    expect(headers["X-Frame-Options"]).toBeUndefined();
    expect(headers["Cache-Control"]).toContain("no-store");
    expect(headers["Content-Security-Policy"]).toContain("script-src 'nonce-abc123nonce' https://telegram.org");
    expect(headers["Content-Security-Policy"]).toContain("style-src 'nonce-abc123nonce'");
    expect(headers["Content-Security-Policy"]).not.toContain("unsafe-inline");
    expect(headers["Content-Security-Policy"]).toContain("frame-src 'none'");
    expect(headers["Content-Security-Policy"]).toContain("worker-src 'none'");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors https://web.telegram.org");
  });
});

describe("Telegram Mini App — Authenticated APIs, Transaction Refresh & Responsible Gaming", () => {
  it("rejects unauthenticated requests with 401 and no-store + Vary headers", async () => {
    const mock = createMiniAppMockDb();
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: mock.db } as unknown as Env;
    const req = new Request("https://example.workers.dev/api/miniapp/bootstrap");
    const res = await handleMiniAppApiRequest(req, env);
    expect(res?.status).toBe(401);
    expect(res?.headers.get("Cache-Control")).toContain("no-store");
    expect(res?.headers.get("Vary")).toContain("X-Telegram-Init-Data");
    const body = (await res!.json()) as any;
    expect(body.code).toBe("MISSING_INIT_DATA");
  });

  it("serves bootstrap with accurate summaries, notifySports default-off, and privacy-safe referrals", async () => {
    const mock = createMiniAppMockDb();
    const env = {
      BOT_TOKEN: TEST_BOT_TOKEN,
      BOT_USERNAME: "fast_1xbetcash_bot",
      MIN_TRANSACTION_LKR: "1000",
      MAX_TRANSACTION_LKR: "500000",
      DB: mock.db,
    } as unknown as Env;

    const initData = await signTelegramInitDataForTest(
      {
        auth_date: String(Math.floor(Date.now() / 1000) - 10),
        start_param: "sports",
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
    expect(body.serverTime).toBeTruthy();
    expect(body.startParam).toBe("sports");
    expect(body.user.id).toBe(777);
    expect(body.transactions).toHaveLength(3);
    expect(body.transactionsSummary).toEqual({
      total: 3,
      pending: 1,
      approved: 1,
      rejected: 1,
      deposits: 2,
      withdrawals: 1,
    });
    expect(body.safety.promoOptIn).toBe(false);
    expect(body.safety.notifySports).toBe(false);
    expect(body.safety.depositLimitLkr).toBeNull();
    expect(body.referrals.totalReferrals).toBe(4);
    expect(body.referrals.referralLink).toBe("https://t.me/fast_1xbetcash_bot?start=ref777");
    expect(body.referrals.totalVolume).toBeUndefined();
  });

  it("supports dedicated /api/miniapp/transactions refresh, filtering, and live status updates", async () => {
    const mock = createMiniAppMockDb();
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: mock.db } as unknown as Env;
    const initData = await signTelegramInitDataForTest(
      {
        auth_date: String(Math.floor(Date.now() / 1000) - 5),
        user: JSON.stringify({ id: 777, first_name: "Kasun" }),
      },
      TEST_BOT_TOKEN
    );

    // Filter PENDING
    const pendingRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/transactions?status=PENDING", {
        headers: { "X-Telegram-Init-Data": initData },
      }),
      env
    );
    expect(pendingRes?.status).toBe(200);
    const pendingBody = (await pendingRes!.json()) as any;
    expect(pendingBody.ok).toBe(true);
    expect(pendingBody.refreshedAt).toBeTruthy();
    expect(pendingBody.transactions).toHaveLength(1);
    expect(pendingBody.transactions[0].id).toBe(101);
    expect(pendingBody.summary.pending).toBe(1);

    // Simulate admin approving deposit #101
    mock.deposits[0].status = "APPROVED";
    mock.deposits[0].updated_at = "2026-12-28 10:25:00";

    const refreshedRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/transactions?kind=DEPOSIT", {
        headers: { "X-Telegram-Init-Data": initData },
      }),
      env
    );
    const refreshedBody = (await refreshedRes!.json()) as any;
    expect(refreshedBody.transactions).toHaveLength(2);
    expect(refreshedBody.transactions.find((t: any) => t.id === 101)?.status).toBe("APPROVED");
    expect(refreshedBody.summary.pending).toBe(0);
    expect(refreshedBody.summary.approved).toBe(2);
  });

  it("supports creating, listing, viewing, and replying to owned tickets while blocking cross-user access", async () => {
    const mock = createMiniAppMockDb();
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: mock.db } as unknown as Env;
    const nowSec = Math.floor(Date.now() / 1000) - 5;
    const user777Init = await signTelegramInitDataForTest(
      { auth_date: String(nowSec), user: JSON.stringify({ id: 777 }) },
      TEST_BOT_TOKEN
    );
    const user999Init = await signTelegramInitDataForTest(
      { auth_date: String(nowSec), user: JSON.stringify({ id: 999 }) },
      TEST_BOT_TOKEN
    );

    const createRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": user777Init, "Content-Type": "application/json" },
        body: JSON.stringify({ category: "SAFETY", subject: "Deposit\u0000 #101", message: "Checking status" }),
      }),
      env
    );
    expect(createRes?.status).toBe(201);
    const created = (await createRes!.json()) as any;
    expect(created.ticketId).toBe(1);

    // List tickets endpoint
    const listRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets", {
        headers: { "X-Telegram-Init-Data": user777Init },
      }),
      env
    );
    expect(listRes?.status).toBe(200);
    const listBody = (await listRes!.json()) as any;
    expect(listBody.tickets).toHaveLength(1);
    expect(listBody.tickets[0].category).toBe("SAFETY");
    expect(listBody.tickets[0].subject).toBe("Deposit #101"); // control char stripped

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

    const threadRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/tickets/1", {
        headers: { "X-Telegram-Init-Data": user777Init },
      }),
      env
    );
    const thread = (await threadRes!.json()) as any;
    expect(thread.messages).toHaveLength(2);
  });

  it("enforces responsible gaming controls: deposit cap bounds, non-shortenable cooling-off, and irreversible self-exclusion", async () => {
    const mock = createMiniAppMockDb();
    const env = {
      BOT_TOKEN: TEST_BOT_TOKEN,
      MIN_TRANSACTION_LKR: "1000",
      MAX_TRANSACTION_LKR: "500000",
      DB: mock.db,
    } as unknown as Env;
    const initData = await signTelegramInitDataForTest(
      { auth_date: String(Math.floor(Date.now() / 1000) - 5), user: JSON.stringify({ id: 777 }) },
      TEST_BOT_TOKEN
    );

    // Reject out-of-range personal deposit limit
    const badCapRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/preferences", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData, "Content-Type": "application/json" },
        body: JSON.stringify({ depositLimitLkr: 500 }),
      }),
      env
    );
    expect(badCapRes?.status).toBe(400);
    expect(((await badCapRes!.json()) as any).code).toBe("INVALID_DEPOSIT_LIMIT");

    // Set valid deposit cap + 7-day cooling off + 18+ confirmation
    const setCapRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/preferences", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData, "Content-Type": "application/json" },
        body: JSON.stringify({ ageConfirmed: true, termsAccepted: true, depositLimitLkr: 15000, coolingOffHours: 168 }),
      }),
      env
    );
    expect(setCapRes?.status).toBe(200);
    const setCapBody = (await setCapRes!.json()) as any;
    expect(setCapBody.safety.ageConfirmed).toBe(true);
    expect(setCapBody.safety.termsAcceptedAt).toBeTruthy();
    expect(setCapBody.safety.depositLimitLkr).toBe(15000);
    expect(setCapBody.safety.coolingOffActive).toBe(true);
    expect(setCapBody.depositRestriction.restricted).toBe(true);
    const sevenDayUntilMs = Date.parse(setCapBody.safety.coolingOffUntil);

    // Attempting 24h break must NOT shorten active 7-day cooling-off
    const shortenRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/preferences", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData, "Content-Type": "application/json" },
        body: JSON.stringify({ coolingOffHours: 24 }),
      }),
      env
    );
    const shortenBody = (await shortenRes!.json()) as any;
    expect(Date.parse(shortenBody.safety.coolingOffUntil)).toBeGreaterThanOrEqual(sevenDayUntilMs);

    // Activate self-exclusion: forces promo OFF
    const selfExRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/preferences", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData, "Content-Type": "application/json" },
        body: JSON.stringify({ selfExcluded: true, promoOptIn: true }),
      }),
      env
    );
    const selfExBody = (await selfExRes!.json()) as any;
    expect(selfExBody.safety.selfExcluded).toBe(true);
    expect(selfExBody.safety.promoOptIn).toBe(false);

    // Subsequent attempt to re-enable promoOptIn while self-excluded MUST remain false
    const promoRetryRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/preferences", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData, "Content-Type": "application/json" },
        body: JSON.stringify({ promoOptIn: true, ageConfirmed: false }),
      }),
      env
    );
    const promoRetryBody = (await promoRetryRes!.json()) as any;
    expect(promoRetryBody.safety.selfExcluded).toBe(true);
    expect(promoRetryBody.safety.promoOptIn).toBe(false);
    expect(promoRetryBody.safety.ageConfirmed).toBe(true); // cannot revoke 18+ confirmation
  });

  it("returns 429 RATE_LIMITED with Retry-After when rate limit is exceeded and 401 SESSION_EXPIRED on stale sessions", async () => {
    const limitedMock = createMiniAppMockDb({ simulateRateLimitExhausted: true });
    const env = { BOT_TOKEN: TEST_BOT_TOKEN, DB: limitedMock.db } as unknown as Env;
    const validInit = await signTelegramInitDataForTest(
      { auth_date: String(Math.floor(Date.now() / 1000) - 5), user: JSON.stringify({ id: 777 }) },
      TEST_BOT_TOKEN
    );
    const limitedRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/transactions", {
        headers: { "X-Telegram-Init-Data": validInit },
      }),
      env
    );
    expect(limitedRes?.status).toBe(429);
    expect(limitedRes?.headers.get("Retry-After")).toBe("60");
    expect(((await limitedRes!.json()) as any).code).toBe("RATE_LIMITED");

    const expiredInit = await signTelegramInitDataForTest(
      { auth_date: String(Math.floor(Date.now() / 1000) - 90_000), user: JSON.stringify({ id: 777 }) },
      TEST_BOT_TOKEN
    );
    const expiredRes = await handleMiniAppApiRequest(
      new Request("https://example.workers.dev/api/miniapp/transactions", {
        headers: { "X-Telegram-Init-Data": expiredInit },
      }),
      env
    );
    expect(expiredRes?.status).toBe(401);
    expect(((await expiredRes!.json()) as any).code).toBe("SESSION_EXPIRED");
  });

  it("serves /miniapp through the Cloudflare Worker with matching CSP nonce on GET and HEAD", async () => {
    const mock = createMiniAppMockDb();
    const env = {
      BOT_TOKEN: TEST_BOT_TOKEN,
      BOT_USERNAME: "fast_1xbetcash_bot",
      ADMIN_IDS: "777",
      ADMIN_CHANNEL_ID: "-1001234567890",
      WEBHOOK_SECRET: "test-webhook-secret-long-enough-16",
      PUBLIC_BASE_URL: "https://fast-xbet.lk",
      CHANNEL_USERNAME: "@fast_xbet_official_tips",
      CHANNEL_URL: "https://t.me/fast_xbet_official_tips",
      MIN_TRANSACTION_LKR: "1000",
      MAX_TRANSACTION_LKR: "500000",
      EZCASH_NUMBER: "0765865387",
      DB: mock.db,
    } as unknown as Env;

    const res = await worker.fetch(new Request("https://fast-xbet.lk/miniapp"), env);
    expect(res.status).toBe(200);
    const csp = res.headers.get("Content-Security-Policy") || "";
    const nonceMatch = csp.match(/script-src 'nonce-([a-zA-Z0-9_-]+)'/);
    expect(nonceMatch).toBeTruthy();
    const body = await res.text();
    expect(body).toContain(`<script nonce="${nonceMatch![1]}">`);
    expect(body).toContain(`<style nonce="${nonceMatch![1]}">`);

    const headRes = await worker.fetch(new Request("https://fast-xbet.lk/miniapp", { method: "HEAD" }), env);
    expect(headRes.status).toBe(200);
    expect(await headRes.text()).toBe("");
  });
});

describe("Telegram Mini App — Complete Localization (SI / EN / TA)", () => {
  it("maintains 100% key parity, non-empty strings, and identical placeholders across si, en, and ta", () => {
    const enKeys = Object.keys(MINI_APP_I18N.en).sort();
    const siKeys = Object.keys(MINI_APP_I18N.si).sort();
    const taKeys = Object.keys(MINI_APP_I18N.ta).sort();

    expect(siKeys).toEqual(enKeys);
    expect(taKeys).toEqual(enKeys);

    const extractPlaceholders = (text: string) => (text.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort();

    for (const key of enKeys as Array<keyof typeof MINI_APP_I18N.en>) {
      const enVal = MINI_APP_I18N.en[key];
      const siVal = MINI_APP_I18N.si[key];
      const taVal = MINI_APP_I18N.ta[key];
      expect(enVal.trim().length, `en.${key} empty`).toBeGreaterThan(0);
      expect(siVal.trim().length, `si.${key} empty`).toBeGreaterThan(0);
      expect(taVal.trim().length, `ta.${key} empty`).toBeGreaterThan(0);
      expect(extractPlaceholders(siVal), `placeholder mismatch si.${key}`).toEqual(extractPlaceholders(enVal));
      expect(extractPlaceholders(taVal), `placeholder mismatch ta.${key}`).toEqual(extractPlaceholders(enVal));
    }
  });

  it("ensures every data-i18n attribute in rendered HTML exists in all three locales", () => {
    const env = { BOT_USERNAME: "fast_1xbetcash_bot", CHANNEL_URL: "https://t.me/fast_xbet_official_tips" } as Env;
    const html = renderMiniAppPage(env, "i18nnonce1");
    const matches = [...html.matchAll(/data-i18n="([a-zA-Z0-9_]+)"/g)].map((m) => m[1]);
    expect(matches.length).toBeGreaterThan(30);
    for (const key of matches) {
      const k = key as keyof typeof MINI_APP_I18N.en;
      expect(MINI_APP_I18N.si[k], `Missing si.${key}`).toBeTruthy();
      expect(MINI_APP_I18N.en[k], `Missing en.${key}`).toBeTruthy();
      expect(MINI_APP_I18N.ta[k], `Missing ta.${key}`).toBeTruthy();
    }
  });
});

describe("Telegram Mini App — Premium Branded UI, Native Nav & Script Integrity", () => {
  const env = { BOT_USERNAME: "fast_1xbetcash_bot", CHANNEL_URL: "https://t.me/fast_xbet_official_tips" } as Env;
  const html = renderMiniAppPage(env, "testnonce999");

  it("renders Fast X Cash brand identity tokens, icon, and strict CSP nonce tags", () => {
    expect(html).toContain("FAST");
    expect(html).toContain("CASH");
    expect(html).toContain(brandIdentity.colors.background);
    expect(html).toContain(brandIdentity.colors.surface);
    expect(html).toContain(brandIdentity.colors.blue);
    expect(html).toContain(brandIdentity.colors.lime);
    expect(html).toContain('src="/favicon-64.png"');
    expect(html).toContain('src="https://telegram.org/js/telegram-web-app.js" nonce="testnonce999"');
    expect(html).toContain('<style nonce="testnonce999">');
    expect(html).toContain('<script nonce="testnonce999">');
  });

  it("contains zero inline style attributes and zero inline HTML event handlers for strict CSP", () => {
    const htmlWithoutScript = html.replace(/<script[\s\S]*?<\/script>/gi, "");
    expect(htmlWithoutScript).not.toMatch(/\sstyle\s*=/i);
    expect(htmlWithoutScript).not.toMatch(/\sonclick\s*=/i);
    expect(htmlWithoutScript).not.toMatch(/\sonchange\s*=/i);
  });

  it("compiles embedded client script cleanly and uses accurate API fields & Telegram native APIs", () => {
    const scriptMatch = html.match(/<script nonce="testnonce999">([\s\S]*?)<\/script>/);
    expect(scriptMatch).toBeTruthy();
    const scriptCode = scriptMatch![1];

    // Valid JavaScript syntax verification
    expect(() => new Function(scriptCode)).not.toThrow();

    // Accurate API data mapping fields
    expect(scriptCode).toContain("pickWinRatePct");
    expect(scriptCode).toContain("roiPct");
    expect(scriptCode).toContain("wonPicks");
    expect(scriptCode).toContain("lostPicks");
    expect(scriptCode).toContain("scoreHome");
    expect(scriptCode).toContain("scoreAway");
    expect(scriptCode).toContain("isLive");
    expect(scriptCode).toContain("/api/miniapp/transactions");

    // Legacy broken field mappings and browser confirm() are removed
    expect(scriptCode).not.toContain("perf30.winRate");
    expect(scriptCode).not.toContain("perf30.roi");
    expect(scriptCode).not.toContain("sc.homeScore");
    expect(scriptCode).not.toContain("sc.awayScore");
    expect(scriptCode).not.toContain("window.confirm");

    // Telegram native navigation & haptics
    expect(scriptCode).toContain("BackButton");
    expect(scriptCode).toContain("HapticFeedback");
    expect(scriptCode).toContain("setHeaderColor");
    expect(scriptCode).toContain("setBackgroundColor");
    expect(scriptCode).toContain("openTelegramLink");
  });

  it("includes accessible ARIA landmarks, responsive safe-area layout, and reduced-motion rules", () => {
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("safe-area-inset-bottom");
    expect(html).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("includes web_app Mini App launcher button in Main Menu when PUBLIC_BASE_URL is HTTPS", () => {
    const menuEnv = {
      PUBLIC_BASE_URL: "https://xbet-telegram-bot.lakmal-gamage.workers.dev",
      CHANNEL_URL: "https://t.me/fast_xbet_official_tips",
    } as Env;
    const mainMenu = createMainMenu(menuEnv, new Set<number>(), getContactConfig(menuEnv));
    const kb = mainMenu(777, "en");
    const buttons = kb.inline_keyboard.flat();
    const webAppBtn = buttons.find((b: any) => b.web_app?.url);
    expect(webAppBtn).toBeDefined();
    expect((webAppBtn as any).web_app.url).toBe("https://xbet-telegram-bot.lakmal-gamage.workers.dev/miniapp");
  });
});
