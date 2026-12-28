import { describe, expect, it } from "vitest";
import { createBot, executionContextStorage, telegramResilienceTransformer } from "../src/bot";
import type { Env } from "../src/types";
import { createD1Database } from "../src/sqlite-d1";
import { handleApiRequest } from "../src/apiRoutes";

function createMockD1(): any {
  const createStmt = () => {
    const stmt: any = {
      bind: (..._args: any[]) => stmt,
      first: async <T = unknown>(): Promise<T | null> => null,
      all: async <T = unknown>(): Promise<{ results: T[] }> => ({ results: [] }),
      run: async () => ({ success: true, meta: { changes: 1 } }),
    };
    return stmt;
  };

  return {
    prepare: (_sql: string) => createStmt(),
    batch: async () => [],
    exec: async () => ({ count: 0, duration: 0 }),
  };
}

const mockEnv: Env = {
  DB: createMockD1(),
  BOT_TOKEN: "123456789:ABCDEF_mock_bot_token_for_tests",
  ADMIN_IDS: "123456789",
  WEBHOOK_SECRET: "mock_secret",
  ADMIN_API_SECRET: "admin_secret_token_123",
  CHANNEL_USERNAME: "@xbet_test",
  CHANNEL_URL: "https://t.me/xbet_test",
  XBET_LINK: "https://example.com",
  XBET_PROMO_CODE: "TEST",
  MIN_TRANSACTION_LKR: "1000",
  MAX_TRANSACTION_LKR: "100000",
  DEPOSIT_INSTRUCTIONS: "Instructions",
};

describe("Telegram Bot Core (createBot)", () => {
  it("initializes a valid grammY bot instance without throwing", () => {
    const bot = createBot(mockEnv);
    expect(bot).toBeDefined();
    expect(bot.api).toBeDefined();
    expect(typeof bot.use).toBe("function");
    expect(typeof bot.command).toBe("function");
    expect(typeof bot.on).toBe("function");
  });

  it("attaches dynamic env and waitUntil from executionContextStorage", async () => {
    let waitUntilCalled = false;
    const updatedEnv: Env = { ...mockEnv, BOT_USERNAME: "fresh_env_bot" };
    const mockWaitUntil = (prom: Promise<unknown>) => {
      waitUntilCalled = true;
      prom.catch(() => {});
    };

    await executionContextStorage.run(
      { env: updatedEnv, waitUntil: mockWaitUntil },
      async () => {
        const store = executionContextStorage.getStore();
        expect(store?.env?.BOT_USERNAME).toBe("fresh_env_bot");
        store?.waitUntil?.(Promise.resolve("test"));
        expect(waitUntilCalled).toBe(true);
      }
    );
  });
});

describe("configured contact buttons", () => {
  const botUser = { id: 999, is_bot: true as const, first_name: "Test Bot", username: "test_bot", can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false, can_connect_to_business: false, has_main_web_app: false, has_topics_enabled: false, allows_users_to_create_topics: false, supports_guest_queries: false, needs_inline_query_location: false, has_topic_sidebar: false, can_manage_bots: false, supports_join_request_queries: false };
  async function pressButton(bot: ReturnType<typeof createBot>, data: string) {
    bot.botInfo = botUser;
    const calls: Array<{ method: string; payload: unknown }> = [];
    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload });
      return { ok: true, result: true } as never;
    });
    await bot.handleUpdate({
      update_id: 42,
      callback_query: {
        id: "button-42",
        chat_instance: "test",
        inline_message_id: "test-message",
        from: { id: 42, is_bot: false, first_name: "Test" },
        data,
      },
    });
    return calls;
  }

  it("keeps the channel link local to each bot instance", async () => {
    const first = createBot(mockEnv);
    createBot({ ...mockEnv, CHANNEL_URL: "https://t.me/another_channel", CHANNEL_USERNAME: "@another_channel" });
    const calls = await pressButton(first, "back");
    const edit = calls.find(call => call.method === "editMessageText");
    expect(JSON.stringify(edit?.payload)).toContain(mockEnv.CHANNEL_URL);
    expect(JSON.stringify(edit?.payload)).not.toContain("another_channel");
  });

  it("routes deposit buttons to the payment keyboard exactly once", async () => {
    const calls = await pressButton(createBot(mockEnv), "deposit");
    const edits = calls.filter(call => call.method === "editMessageText");
    expect(edits).toHaveLength(1);
    expect(JSON.stringify(edits[0].payload)).toContain("pay_dep:");
  });

  it.each(["dep:approve:1", "wd:approve:1"])("rejects non-admin decisions for %s", async data => {
    const calls = await pressButton(createBot(mockEnv), data);
    expect(calls).toContainEqual({
      method: "answerCallbackQuery",
      payload: expect.objectContaining({ text: "Admin access required", show_alert: true }),
    });
  });

  async function commandLinks(command: string, contacts: Partial<Env>) {
    const env = { ...mockEnv, ...contacts };
    const bot = createBot(env);
    bot.botInfo = botUser;
    const urls: string[] = [];
    bot.api.config.use(async (_prev, method, payload) => {
      if (method === "sendMessage") {
        const keyboard = (payload as { reply_markup?: { inline_keyboard?: Array<Array<{ url?: string }>> } }).reply_markup?.inline_keyboard;
        for (const row of keyboard || []) for (const button of row) if (button.url) urls.push(button.url);
      }
      return { ok: true, result: true } as never;
    });
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 10,
      message: {
        message_id: 10,
        date: 1700000000,
        chat: { id: 123456789, type: "private", first_name: "Test" },
        from: { id: 123456789, is_bot: false, first_name: "Test" },
        text: command,
        entities: [{ type: "bot_command", offset: 0, length: command.length }],
      },
    }));
    return urls;
  }

  it("routes a synthetic privacy ticket to the general authenticated administrator queue, not a named recipient", async () => {
    const env = { ...mockEnv, DB: createD1Database(":memory:") };
    const bot = createBot(env);
    bot.botInfo = botUser;
    const replies: string[] = [];
    bot.api.config.use(async (_prev, method, payload) => {
      if (method === "sendMessage") replies.push(String((payload as { text?: string }).text));
      return { ok: true, result: true } as never;
    });
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 201, message: {
        message_id: 201, date: 1700000000,
        chat: { id: 707001, type: "private", first_name: "Synthetic" },
        from: { id: 707001, is_bot: false, first_name: "Synthetic" },
        text: "/ticket Privacy request | Synthetic question",
        entities: [{ type: "bot_command", offset: 0, length: 7 }],
      },
    }));
    expect(replies.join(" ")).toMatch(/Support [Tt]icket #/);
    const denied = await handleApiRequest(new Request("https://worker.test/api/admin/tickets"), env);
    expect(denied?.status).toBe(401);
    const response = await handleApiRequest(new Request("https://worker.test/api/admin/tickets", {
      headers: { Authorization: `Bearer ${env.ADMIN_API_SECRET}` },
    }), env);
    expect(response?.status).toBe(200);
    const data = await response?.json();
    expect(data).toMatchObject({ ok: true, tickets: [{ subject: "Privacy request", category: "GENERAL", status: "OPEN", assigned_admin_id: null }] });
  });

  it.each(["/start", "/menu", "/help", "/ticket"])("normalizes links for %s and hides missing/invalid links", async (command) => {
    const configured = await commandLinks(command, { WHATSAPP_NUMBER: "077-000-0000", FACEBOOK_PAGE_URL: "https://facebook.com/fastxcash/" });
    expect(configured).toContain("https://wa.me/94770000000");
    if (command === "/menu" || command === "/help") expect(configured).toContain("https://www.facebook.com/fastxcash");
    for (const contacts of [{}, { WHATSAPP_NUMBER: "12345", FACEBOOK_PAGE_URL: "https://evil.com/" }]) {
      const urls = await commandLinks(command, contacts);
      const hosts = urls.map((url) => new URL(url).hostname);
      expect(hosts).not.toContain("wa.me");
      expect(hosts).not.toContain("facebook.com");
      expect(hosts).not.toContain("www.facebook.com");
      expect(hosts).not.toContain("evil.com");
    }
  });

  it("uses WhatsApp Community on /start and /menu while keeping direct WhatsApp support on /help and /ticket", async () => {
    const contacts = {
      WHATSAPP_NUMBER: "077-000-0000",
      WHATSAPP_COMMUNITY_URL: "https://chat.whatsapp.com/KmB4wCtkl32AzlYFS55V9c",
      FACEBOOK_PAGE_URL: "https://facebook.com/fastxcash/",
    };
    for (const menuCommand of ["/start", "/menu"]) {
      const urls = await commandLinks(menuCommand, contacts);
      expect(urls).toContain("https://chat.whatsapp.com/KmB4wCtkl32AzlYFS55V9c");
      expect(urls).not.toContain("https://wa.me/94770000000");
    }
    for (const supportCommand of ["/help", "/ticket"]) {
      const urls = await commandLinks(supportCommand, contacts);
      expect(urls).toContain("https://wa.me/94770000000");
      expect(urls).not.toContain("https://chat.whatsapp.com/KmB4wCtkl32AzlYFS55V9c");
    }
    const invalidUrls = await commandLinks("/menu", { WHATSAPP_COMMUNITY_URL: "https://evil.com/fake" });
    expect(invalidUrls.map((u) => new URL(u).hostname)).not.toContain("evil.com");
  });

  it("opens deposit flow with prefilled amount on /start dep_5000", async () => {
    const env = { ...mockEnv, DB: createD1Database(":memory:") };
    const bot = createBot(env);
    bot.botInfo = botUser;
    const calls: Array<{ method: string; payload: unknown }> = [];
    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload });
      return { ok: true, result: true } as never;
    });
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 302,
      message: {
        message_id: 302,
        date: 1700000000,
        chat: { id: 707003, type: "private", first_name: "DepUser" },
        from: { id: 707003, is_bot: false, first_name: "DepUser" },
        text: "/start dep_5000",
        entities: [{ type: "bot_command", offset: 0, length: 6 }],
      },
    }));
    const msg = calls.find((c) => c.method === "sendMessage");
    expect(JSON.stringify(msg?.payload)).toContain("LKR 5,000");
    expect(JSON.stringify(msg?.payload)).toContain("pay_dep:");
  });

  it("enforces force-join on /tips for non-members", async () => {
    const env = { ...mockEnv, DB: createD1Database(":memory:") };
    const bot = createBot(env);
    bot.botInfo = botUser;
    const calls: Array<{ method: string; payload: unknown }> = [];
    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload });
      if (method === "getChat") return { ok: true, result: { id: -1001, type: "channel" } } as never;
      if (method === "getChatMember") return { ok: true, result: { status: "left" } } as never;
      return { ok: true, result: true } as never;
    });
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 303,
      message: {
        message_id: 303,
        date: 1700000000,
        chat: { id: 707004, type: "private", first_name: "NonMember" },
        from: { id: 707004, is_bot: false, first_name: "NonMember" },
        text: "/tips",
        entities: [{ type: "bot_command", offset: 0, length: 5 }],
      },
    }));
    const msg = calls.find((c) => c.method === "sendMessage");
    expect(JSON.stringify(msg?.payload)).toContain("check_channel_join");
  });

  it("falls back to reply when editMessageText fails on choose_lang", async () => {
    const env = { ...mockEnv, DB: createD1Database(":memory:") };
    const bot = createBot(env);
    bot.botInfo = botUser;
    const calls: Array<{ method: string; payload: unknown }> = [];
    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload });
      if (method === "editMessageText") throw new Error("Bad Request: message can't be edited");
      return { ok: true, result: true } as never;
    });
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 304,
      callback_query: {
        id: "cb-304",
        chat_instance: "test",
        message: { message_id: 1, date: 1700000000, chat: { id: 707005, type: "private", first_name: "LangUser" } },
        from: { id: 707005, is_bot: false, first_name: "LangUser" },
        data: "choose_lang",
      },
    }));
    expect(calls.some((c) => c.method === "sendMessage")).toBe(true);
  });

  it("deduplicates repeated webhook update_id values", async () => {
    const env = { ...mockEnv, DB: createD1Database(":memory:") };
    const bot = createBot(env);
    bot.botInfo = botUser;
    let sendCount = 0;
    bot.api.config.use(async (_prev, method) => {
      if (method === "sendMessage") sendCount += 1;
      return { ok: true, result: true } as never;
    });
    const update = {
      update_id: 9001,
      message: {
        message_id: 1,
        date: 1700000000,
        chat: { id: 707006, type: "private" as const, first_name: "DupUser" },
        from: { id: 707006, is_bot: false, first_name: "DupUser" },
        text: "/limits",
        entities: [{ type: "bot_command" as const, offset: 0, length: 7 }],
      },
    };
    await executionContextStorage.run({ env }, () => bot.handleUpdate(update));
    await executionContextStorage.run({ env }, () => bot.handleUpdate(update));
    expect(sendCount).toBe(1);
  });

  it("falls back to plain text on Telegram entity parse errors", async () => {
    const payloads: Array<Record<string, unknown>> = [];
    const res = await telegramResilienceTransformer(
      async (_method, payload) => {
        const copy = { ...(payload as Record<string, unknown>) };
        payloads.push(copy);
        if (copy.parse_mode) {
          return { ok: false, error_code: 400, description: "Bad Request: can't parse entities" } as never;
        }
        return { ok: true, result: { message_id: 1 } } as never;
      },
      "sendMessage",
      { chat_id: 707007, text: "*broken", parse_mode: "Markdown" } as never
    );
    expect(res.ok).toBe(true);
    expect(payloads.length).toBe(2);
    expect(payloads[0].parse_mode).toBe("Markdown");
    expect(payloads[1].parse_mode).toBeUndefined();
  });

  it("supports interactive multi-step /ticket flow in Sinhala", async () => {
    const env = { ...mockEnv, DB: createD1Database(":memory:") };
    const bot = createBot(env);
    bot.botInfo = botUser;
    const replies: string[] = [];
    bot.api.config.use(async (_prev, method, payload) => {
      if (method === "sendMessage") replies.push(String((payload as { text?: string }).text));
      return { ok: true, result: true } as never;
    });
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 9003,
      message: {
        message_id: 3,
        date: 1700000000,
        chat: { id: 707008, type: "private", first_name: "TicketUser" },
        from: { id: 707008, is_bot: false, first_name: "TicketUser" },
        text: "/ticket",
        entities: [{ type: "bot_command", offset: 0, length: 7 }],
      },
    }));
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 9004,
      message: {
        message_id: 4,
        date: 1700000001,
        chat: { id: 707008, type: "private", first_name: "TicketUser" },
        from: { id: 707008, is_bot: false, first_name: "TicketUser" },
        text: "Deposit issue",
      },
    }));
    await executionContextStorage.run({ env }, () => bot.handleUpdate({
      update_id: 9005,
      message: {
        message_id: 5,
        date: 1700000002,
        chat: { id: 707008, type: "private", first_name: "TicketUser" },
        from: { id: 707008, is_bot: false, first_name: "TicketUser" },
        text: "My deposit #45 is still pending after 30 minutes.",
      },
    }));
    expect(replies.join(" ")).toContain("Support Ticket #1");
  });
});
