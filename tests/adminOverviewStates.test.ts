import { describe, expect, it } from "vitest";
import { maskPaymentSetting } from "../src/admin/components";
import { renderAdminPage } from "../src/adminPage";
import { handleApiRequest } from "../src/apiRoutes";
import { createD1Database } from "../src/sqlite-d1";
import type { Env, SystemStats } from "../src/types";

const SECRET = "super_secret_admin_token_12345";

const zeroStats: SystemStats = {
  totalUsers: 0,
  todayUsers: 0,
  pendingDeposits: 0,
  approvedDepositsCount: 0,
  approvedDepositsVolume: 0,
  rejectedDepositsCount: 0,
  pendingWithdrawals: 0,
  approvedWithdrawalsCount: 0,
  approvedWithdrawalsVolume: 0,
  rejectedWithdrawalsCount: 0,
  todayDepositsVolume: 0,
  todayWithdrawalsVolume: 0,
};

function makeEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createD1Database(":memory:"),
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
    BANK_DETAILS: "BOC 009988776655",
    EZCASH_NUMBER: "0771234567",
    WHATSAPP_NUMBER: "+94779998888",
    ...overrides,
  };
}

describe("maskPaymentSetting", () => {
  it("never exposes full bank details or phone numbers", () => {
    expect(maskPaymentSetting("")).toBe("Not Configured");
    expect(maskPaymentSetting("   ")).toBe("Not Configured");
    expect(maskPaymentSetting(undefined)).toBe("Not Configured");
    expect(maskPaymentSetting("1234")).toBe("Configured");
    expect(maskPaymentSetting("BOC 009988776655")).toBe("Configured (••••6655)");
    expect(maskPaymentSetting("0771234567")).toBe("Configured (••••4567)");
  });
});

describe("admin overview unavailable states & masked settings", () => {
  it("renders Unavailable instead of false zeros when statsAvailable is false", () => {
    const html = renderAdminPage(
      makeEnv(),
      new Request("https://localhost/admin"),
      { stats: zeroStats, statsAvailable: false, alertsAvailable: false, trends: [], days: 7, metric: "volume", isAuthorized: true },
      "testnonce"
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("Summary metrics are temporarily unavailable");
    expect(html).toContain("Unavailable");
    expect(html).toContain("Operational alerts unavailable");
    expect(html).not.toContain("All financial operations and bot webhooks running normal.");
  });

  it("masks raw payment details in authenticated /admin HTML", async () => {
    const env = makeEnv();
    const res = await handleApiRequest(
      new Request("https://localhost/admin", { headers: { "x-admin-secret": SECRET } }),
      env
    );
    expect(res?.status).toBe(200);
    const html = (await res?.text()) || "";
    expect(html).toContain("Configured (••••6655)");
    expect(html).toContain("Configured (••••4567)");
    expect(html).toContain("Configured (••••8888)");
    expect(html).not.toContain("BOC 009988776655");
    expect(html).not.toContain("0771234567");
    expect(html).not.toContain("+94779998888");
  });
});
