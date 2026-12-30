import { describe, expect, it } from "vitest";
import brandIdentity from "../src/brandIdentity.json";
import { renderBrandTokenCss, BRAND_TOKENS } from "../src/admin/brandStyles";
import { ADMIN_NAV_ITEMS } from "../src/admin/shell";
import { escapeHtml, renderStateBanner, renderStatusBadge } from "../src/admin/components";
import { renderAdminLoginPage, renderAdminPage } from "../src/adminPage";
import { renderTrendsChartSvg } from "../src/adminChart";
import { renderLandingPage } from "../src/landingPage";
import type { Env, SystemStats, DailyTrendItem } from "../src/types";
import { createMockD1 } from "./helpers/mockD1";

const mockEnv: Env = {
  DB: createMockD1(),
  BOT_TOKEN: "mock_token",
  ADMIN_IDS: "123456789",
  ADMIN_CHANNEL_ID: "-100123456789",
  WEBHOOK_SECRET: "mock_secret_webhook",
  ADMIN_API_SECRET: "super_secret_admin_token_12345",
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
  PUBLIC_BASE_URL: "https://fastxcash.example.com",
};

const sampleStats: SystemStats = {
  totalUsers: 42,
  todayUsers: 3,
  pendingDeposits: 1,
  approvedDepositsCount: 10,
  approvedDepositsVolume: 25000,
  rejectedDepositsCount: 0,
  pendingWithdrawals: 0,
  approvedWithdrawalsCount: 4,
  approvedWithdrawalsVolume: 10000,
  rejectedWithdrawalsCount: 0,
  todayDepositsVolume: 5000,
  todayWithdrawalsVolume: 2000,
};

const sampleTrends: DailyTrendItem[] = [
  {
    date: "2026-12-29",
    label: "Dec 29",
    depositCount: 2,
    depositVolume: 5000,
    approvedDepositCount: 2,
    approvedDepositVolume: 5000,
    withdrawalCount: 1,
    withdrawalVolume: 2000,
    approvedWithdrawalCount: 1,
    approvedWithdrawalVolume: 2000,
    netVolume: 3000,
    totalTransactions: 3,
  },
];

describe("shared Fast X Cash brand tokens", () => {
  it("serializes exact brandIdentity.json primary colors", () => {
    const css = renderBrandTokenCss();
    expect(css).toContain(`--fx-bg: ${brandIdentity.colors.background};`);
    expect(css).toContain(`--fx-surface: ${brandIdentity.colors.surface};`);
    expect(css).toContain(`--fx-surface-alt: ${brandIdentity.colors.surfaceAlt};`);
    expect(css).toContain(`--fx-lime: ${brandIdentity.colors.lime};`);
    expect(css).toContain(`--fx-blue: ${brandIdentity.colors.blue};`);
    expect(css).toContain(`--fx-positive: ${brandIdentity.colors.positive};`);
    expect(css).toContain(`--fx-negative: ${brandIdentity.colors.negative};`);
    expect(css).toContain(`--fx-pending: ${brandIdentity.colors.pending};`);
  });

  it("exposes shared tokens on landing page while preserving landing surface overrides", () => {
    const html = renderLandingPage(mockEnv, new Request("https://fastxcash.example.com/"), "testnonce");
    expect(html).toContain(`--fx-bg: ${brandIdentity.colors.background};`);
    expect(html).toContain(`--fx-lime: ${brandIdentity.colors.lime};`);
    expect(html).toContain("--surface: #111F34;");
    expect(html).toContain("--surface-2: #0A1526;");
  });
});

describe("branded admin login page", () => {
  it("uses Fast X Cash tokens, visible label, and no legacy green/gold palette", () => {
    const html = renderAdminLoginPage(mockEnv, "loginnonce", { error: "Invalid secret" });
    expect(html).toContain(`<meta name="theme-color" content="${BRAND_TOKENS.bg}">`);
    expect(html).toContain(`--fx-bg: ${brandIdentity.colors.background};`);
    expect(html).toContain(`--fx-lime: ${brandIdentity.colors.lime};`);
    expect(html).not.toContain("#0C1F1A");
    expect(html).not.toContain("#132E27");
    expect(html).not.toContain("#F5B700");
    expect(html).toContain('<label class="field-label" for="admin-secret-input">Admin API secret</label>');
    expect(html).toContain('role="alert"');
    expect(html).toContain('nonce="loginnonce"');
    expect(html).not.toContain("Total Users");
    expect(html).not.toContain("Approved Deposits");
  });
});

describe("responsive admin dashboard shell & chart accessibility", () => {
  it("renders semantic landmarks, mobile drawer controls, and zero broken sidebar anchors", () => {
    const html = renderAdminPage(
      mockEnv,
      new Request("https://fastxcash.example.com/admin"),
      { stats: sampleStats, trends: sampleTrends, days: 7, metric: "volume", isAuthorized: true },
      "dashnonce"
    );

    expect(html).toContain(`<meta name="theme-color" content="${BRAND_TOKENS.bg}">`);
    expect(html).toContain('id="admin-shell"');
    expect(html).toContain('id="admin-sidebar"');
    expect(html).toContain('id="admin-menu-toggle"');
    expect(html).toContain('aria-controls="admin-sidebar"');
    expect(html).toContain('<main id="admin-main" class="admin-content">');
    expect(html).toContain('class="admin-skip-link"');
    expect(html).toContain('id="btn-topbar-signout"');
    expect(html).toContain('nonce="dashnonce"');
    expect(html).not.toContain("#0C1F1A");
    expect(html).not.toContain("#132E27");
    expect(html).not.toContain("#F5B700");

    for (const item of ADMIN_NAV_ITEMS) {
      expect(item.href.startsWith("#")).toBe(true);
      const targetId = item.href.slice(1);
      expect(html).toContain(`id="${targetId}"`);
    }

    expect(html).not.toMatch(/\son(?:click|change|submit)=/i);
  });

  it("renders accessible trends SVG using shared brand chart tokens", () => {
    const svg = renderTrendsChartSvg(sampleTrends, { metric: "volume" });
    expect(svg).toContain('role="img"');
    expect(svg).toContain('id="d3-trends-title"');
    expect(svg).toContain('id="d3-trends-desc"');
    expect(svg).toContain(brandIdentity.colors.positive);
    expect(svg).toContain(brandIdentity.colors.pending);
    expect(svg).not.toContain("#10b981");
    expect(svg).not.toContain("#f59e0b");
  });
});

describe("reusable operational UI components", () => {
  it("escapes untrusted text in state banners and status badges", () => {
    expect(escapeHtml('<script>"x"</script>')).toBe("&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
    const errBanner = renderStateBanner("error", "<b>DB down</b>");
    expect(errBanner).toContain('role="alert"');
    expect(errBanner).toContain("&lt;b&gt;DB down&lt;/b&gt;");
    const badge = renderStatusBadge("Approved", "positive");
    expect(badge).toContain("Approved");
  });
});
