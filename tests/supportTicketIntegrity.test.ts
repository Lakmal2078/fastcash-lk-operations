import { describe, expect, it } from "vitest";
import { handleApiRequest } from "../src/apiRoutes";
import {
  addSupportTicketMessage,
  createSupportTicket,
  getSupportTicketById,
  getSupportTicketMessages,
  saveUser,
} from "../src/db";
import { createD1Database } from "../src/sqlite-d1";
import type { D1Database, Env } from "../src/types";

const SECRET = "super_secret_admin_token_12345";

function makeEnv(db: D1Database): Env {
  return {
    DB: db,
    BOT_TOKEN: "mock_token",
    ADMIN_IDS: "123456789",
    ADMIN_CHANNEL_ID: "-100123456789",
    WEBHOOK_SECRET: "mock_secret_webhook",
    ADMIN_API_SECRET: SECRET,
    CHANNEL_USERNAME: "fastxcash_test",
    CHANNEL_URL: "https://t.me/fastxcash_test",
    TIPS_CHANNEL_ID: "-100987654321",
    TIPS_CHANNEL_URL: "https://t.me/tips_test",
    ODDS_API_KEY: "mock_odds_key",
    XBET_LINK: "https://example.com",
    XBET_PROMO_CODE: "TEST",
    MIN_TRANSACTION_LKR: "100",
    MAX_TRANSACTION_LKR: "100000",
    DEPOSIT_INSTRUCTIONS: "Instructions",
  };
}

function adminReq(url: string, init?: RequestInit): Request {
  return new Request(url, {
    ...init,
    headers: {
      "x-admin-secret": SECRET,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
}

describe("support ticket integrity", () => {
  it("rejects invalid status filter on GET /api/admin/tickets", async () => {
    const res = await handleApiRequest(
      adminReq("https://localhost/api/admin/tickets?status=INVALID"),
      makeEnv(createD1Database(":memory:"))
    );
    expect(res?.status).toBe(400);
  });

  it("accepts case-insensitive valid status filter on GET /api/admin/tickets", async () => {
    const db = createD1Database(":memory:");
    await saveUser(db, 101, "user101", "User 101", null, "en");
    const id = await createSupportTicket(db, 101, "Deposit help", "DEPOSIT", "Need help");
    const env = makeEnv(db);
    const patchRes = await handleApiRequest(
      adminReq("https://localhost/api/admin/tickets", {
        method: "PATCH",
        body: JSON.stringify({ id, status: "CLOSED", reply: "All set" }),
      }),
      env
    );
    expect(patchRes?.status).toBe(200);

    const res = await handleApiRequest(adminReq("https://localhost/api/admin/tickets?status=closed"), env);
    expect(res?.status).toBe(200);
    const data = (await res?.json()) as { ok: boolean; tickets: Array<{ id: number; status: string }> };
    expect(data.ok).toBe(true);
    expect(data.tickets.some((tk) => tk.id === id && tk.status === "CLOSED")).toBe(true);
  });

  it("preserves CLOSED status when replying via PATCH /api/admin/tickets", async () => {
    const db = createD1Database(":memory:");
    await saveUser(db, 102, "user102", "User 102", null, "en");
    const id = await createSupportTicket(db, 102, "Withdrawal question", "WITHDRAWAL", "Status?");
    const res = await handleApiRequest(
      adminReq("https://localhost/api/admin/tickets", {
        method: "PATCH",
        body: JSON.stringify({ id, status: "CLOSED", reply: "Completed and verified." }),
      }),
      makeEnv(db)
    );
    expect(res?.status).toBe(200);
    const body = (await res?.json()) as { ok: boolean; status: string; replySaved: boolean };
    expect(body).toMatchObject({ ok: true, status: "CLOSED", replySaved: true });

    const ticket = await getSupportTicketById(db, id);
    expect(ticket.status).toBe("CLOSED");
    expect(ticket.closed_at).toBeTruthy();
    expect(ticket.admin_reply).toBe("Completed and verified.");

    const msgs = await getSupportTicketMessages(db, id);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].message).toBe("Completed and verified.");
  });

  it("preserves OPEN status override in addSupportTicketMessage", async () => {
    const db = createD1Database(":memory:");
    await saveUser(db, 103, "user103", "User 103", null, "en");
    const id = await createSupportTicket(db, 103, "Account issue", "ACCOUNT", "Locked");
    await addSupportTicketMessage(db, id, "ADMIN", 99, "Please share ID", null, "OPEN");
    const ticket = await getSupportTicketById(db, id);
    expect(ticket.status).toBe("OPEN");
  });

  it("rejects oversized reply and missing ticket", async () => {
    const env = makeEnv(createD1Database(":memory:"));
    const oversized = await handleApiRequest(
      adminReq("https://localhost/api/admin/tickets", {
        method: "PATCH",
        body: JSON.stringify({ id: 1, status: "PENDING", reply: "x".repeat(4001) }),
      }),
      env
    );
    expect(oversized?.status).toBe(400);

    const missing = await handleApiRequest(
      adminReq("https://localhost/api/admin/tickets", {
        method: "PATCH",
        body: JSON.stringify({ id: 999999, status: "CLOSED", reply: "nope" }),
      }),
      env
    );
    expect(missing?.status).toBe(404);
  });

  it("surfaces D1 failures instead of swallowing them", async () => {
    const realDb = createD1Database(":memory:");
    const failingTicketsDb = {
      prepare(sql: string) {
        if (sql.includes("support_ticket")) {
          return {
            bind() {
              return {
                async all() {
                  throw new Error("D1_DOWN");
                },
                async first() {
                  throw new Error("D1_DOWN");
                },
                async run() {
                  throw new Error("D1_DOWN");
                },
              };
            },
          };
        }
        return realDb.prepare(sql);
      },
    } as unknown as D1Database;

    await expect(getSupportTicketMessages(failingTicketsDb, 1)).rejects.toThrow("D1_DOWN");

    const res = await handleApiRequest(
      adminReq("https://localhost/api/admin/tickets", {
        method: "PATCH",
        body: JSON.stringify({ id: 1, status: "CLOSED", reply: "done" }),
      }),
      makeEnv(failingTicketsDb)
    );
    expect(res?.status).toBe(503);
  });
});
