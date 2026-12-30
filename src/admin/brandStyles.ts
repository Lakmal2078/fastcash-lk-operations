import brandIdentity from "../brandIdentity.json";

export interface BrandTokenMap {
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceAlt: string;
  lime: string;
  limeHover: string;
  limeInk: string;
  blue: string;
  white: string;
  muted: string;
  faint: string;
  positive: string;
  negative: string;
  pending: string;
  border: string;
  borderStrong: string;
  focus: string;
  radius: string;
  radiusLg: string;
  sans: string;
  num: string;
}

export const BRAND_TOKENS: Readonly<BrandTokenMap> = Object.freeze({
  bg: brandIdentity.colors.background,
  bgElevated: "#0A1526",
  surface: brandIdentity.colors.surface,
  surfaceAlt: brandIdentity.colors.surfaceAlt,
  lime: brandIdentity.colors.lime,
  limeHover: "#A0FF64",
  limeInk: brandIdentity.colors.background,
  blue: brandIdentity.colors.blue,
  white: brandIdentity.colors.white,
  muted: brandIdentity.colors.muted,
  faint: "#7D8FA6",
  positive: brandIdentity.colors.positive,
  negative: brandIdentity.colors.negative,
  pending: brandIdentity.colors.pending,
  border: "rgba(167, 182, 202, 0.16)",
  borderStrong: "rgba(167, 182, 202, 0.28)",
  focus: brandIdentity.colors.lime,
  radius: "8px",
  radiusLg: "12px",
  sans: `"Noto Sans Sinhala", "Noto Sans Tamil", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`,
  num: `ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`,
});

export const BRAND_CHART_COLORS = Object.freeze({
  deposits: BRAND_TOKENS.positive,
  depositsStroke: BRAND_TOKENS.lime,
  withdrawals: BRAND_TOKENS.pending,
  withdrawalsStroke: BRAND_TOKENS.pending,
  netPositive: BRAND_TOKENS.positive,
  netNegative: BRAND_TOKENS.negative,
  accent: BRAND_TOKENS.blue,
  axisText: BRAND_TOKENS.muted,
  gridLine: "rgba(167, 182, 202, 0.14)",
  axisLine: "rgba(167, 182, 202, 0.26)",
  titleText: BRAND_TOKENS.white,
  legendText: BRAND_TOKENS.white,
  surface: BRAND_TOKENS.surface,
});

/**
 * Pure CSS custom-property serializer shared by Landing Page and Admin Console.
 * Callers can pass pixel-parity overrides (for example landing's --surface).
 */
export function renderBrandTokenCss(overrides: Record<string, string> = {}): string {
  const base: Record<string, string> = {
    "--fx-bg": BRAND_TOKENS.bg,
    "--fx-bg-elevated": BRAND_TOKENS.bgElevated,
    "--fx-surface": BRAND_TOKENS.surface,
    "--fx-surface-alt": BRAND_TOKENS.surfaceAlt,
    "--fx-lime": BRAND_TOKENS.lime,
    "--fx-lime-hi": BRAND_TOKENS.limeHover,
    "--fx-lime-ink": BRAND_TOKENS.limeInk,
    "--fx-blue": BRAND_TOKENS.blue,
    "--fx-white": BRAND_TOKENS.white,
    "--fx-muted": BRAND_TOKENS.muted,
    "--fx-faint": BRAND_TOKENS.faint,
    "--fx-positive": BRAND_TOKENS.positive,
    "--fx-negative": BRAND_TOKENS.negative,
    "--fx-pending": BRAND_TOKENS.pending,
    "--fx-border": BRAND_TOKENS.border,
    "--fx-border-strong": BRAND_TOKENS.borderStrong,
    "--fx-focus": BRAND_TOKENS.focus,
    "--fx-radius": BRAND_TOKENS.radius,
    "--fx-radius-lg": BRAND_TOKENS.radiusLg,
    "--fx-sans": BRAND_TOKENS.sans,
    "--fx-num": BRAND_TOKENS.num,
    ...overrides,
  };

  return Object.entries(base)
    .map(([key, value]) => `      ${key}: ${value};`)
    .join("\n");
}

/**
 * Shared CSS for the unauthenticated /admin login view.
 * Uses the exact Fast X Cash brand palette with accessible focus and error states.
 */
export const ADMIN_LOGIN_CSS = `
    :root {
${renderBrandTokenCss()}
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { max-width: 100%; overflow-x: clip; }
    body {
      background:
        radial-gradient(900px 420px at 85% -10%, rgba(40, 181, 255, 0.12), transparent 60%),
        radial-gradient(700px 380px at 10% 110%, rgba(124, 255, 43, 0.08), transparent 60%),
        var(--fx-bg);
      color: var(--fx-white);
      font-family: var(--fx-sans);
      font-size: 15px;
      line-height: 1.6;
      padding: 24px 16px;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .login-card {
      width: 100%;
      max-width: 400px;
      background: var(--fx-surface);
      border: 1px solid var(--fx-border-strong);
      border-radius: var(--fx-radius-lg);
      padding: 28px 24px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
    }
    .login-brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
    }
    .login-logo {
      width: 42px;
      height: 42px;
      display: inline-flex;
      border-radius: 10px;
      overflow: hidden;
      flex-shrink: 0;
      border: 1px solid var(--fx-border);
    }
    .login-brand-name {
      font-size: 16px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--fx-white);
      line-height: 1.2;
    }
    .login-brand-sub {
      font-size: 12px;
      color: var(--fx-muted);
    }
    .login-card h1 {
      font-size: 22px;
      font-weight: 800;
      margin-bottom: 6px;
      color: var(--fx-white);
      letter-spacing: -0.01em;
    }
    .login-subtitle {
      color: var(--fx-muted);
      font-size: 14px;
      margin-bottom: 18px;
    }
    .login-error {
      background: rgba(220, 38, 38, 0.14);
      border: 1px solid rgba(220, 38, 38, 0.48);
      color: #FCA5A5;
      border-radius: var(--fx-radius);
      padding: 10px 12px;
      font-size: 13px;
      margin-bottom: 16px;
    }
    .field-label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: var(--fx-white);
      margin-bottom: 6px;
    }
    .auth-input {
      width: 100%;
      min-height: 44px;
      padding: 10px 12px;
      border-radius: var(--fx-radius);
      border: 1px solid var(--fx-border-strong);
      background: var(--fx-bg);
      color: var(--fx-white);
      font: inherit;
      font-size: 14px;
    }
    .auth-input::placeholder { color: var(--fx-faint); }
    .auth-input:focus-visible {
      outline: 2px solid var(--fx-focus);
      outline-offset: 2px;
      border-color: var(--fx-focus);
    }
    .login-submit {
      width: 100%;
      min-height: 44px;
      margin-top: 14px;
      border-radius: var(--fx-radius);
      border: 0;
      background: var(--fx-lime);
      color: var(--fx-lime-ink);
      font: inherit;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
    }
    .login-submit:hover { background: var(--fx-lime-hi); }
    .login-submit:focus-visible { outline: 2px solid var(--fx-white); outline-offset: 2px; }
    .login-back {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-top: 16px;
      min-height: 44px;
      padding: 10px 4px;
      font-size: 13px;
      color: var(--fx-muted);
      text-decoration: none;
    }
    .login-back:hover { color: var(--fx-lime); }
    .login-back:focus-visible { outline: 2px solid var(--fx-focus); outline-offset: 2px; border-radius: 4px; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }
`;

/**
 * Shared responsive shell & operational component CSS for the authenticated Admin Console.
 */
export const ADMIN_SHELL_CSS = `
    .admin-skip-link {
      position: absolute;
      left: -9999px;
      top: 8px;
      z-index: 120;
      background: var(--fx-lime);
      color: var(--fx-lime-ink);
      padding: 10px 14px;
      border-radius: var(--fx-radius);
      font-weight: 700;
      text-decoration: none;
    }
    .admin-skip-link:focus { left: 12px; }

    .admin-shell {
      display: grid;
      grid-template-columns: 248px minmax(0, 1fr);
      min-height: 100vh;
      width: 100%;
      max-width: 100%;
    }
    .admin-sidebar {
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
      background: var(--fx-bg-elevated);
      border-right: 1px solid var(--fx-border);
      padding: 18px 14px 24px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .admin-sidebar-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 6px 14px;
      border-bottom: 1px solid var(--fx-border);
      text-decoration: none;
      color: var(--fx-white);
    }
    .admin-sidebar-logo {
      width: 34px;
      height: 34px;
      display: inline-flex;
      border-radius: 8px;
      overflow: hidden;
      flex-shrink: 0;
      border: 1px solid var(--fx-border);
    }
    .admin-sidebar-title {
      font-size: 15px;
      font-weight: 800;
      line-height: 1.2;
      color: var(--fx-white);
    }
    .admin-sidebar-sub {
      font-size: 11px;
      color: var(--fx-muted);
      display: block;
    }
    .admin-nav-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .admin-nav-link {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 44px;
      padding: 9px 12px;
      border-radius: var(--fx-radius);
      color: var(--fx-muted);
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
      border: 1px solid transparent;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .admin-nav-link:hover {
      background: var(--fx-surface);
      color: var(--fx-white);
    }
    .admin-nav-link[aria-current="location"],
    .admin-nav-link.is-active {
      background: var(--fx-surface-alt);
      color: var(--fx-lime);
      border-color: rgba(124, 255, 43, 0.35);
    }
    .admin-sidebar-footer {
      margin-top: auto;
      padding-top: 14px;
      border-top: 1px solid var(--fx-border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .admin-shell-main {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .admin-topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 20px;
      background: rgba(5, 9, 20, 0.92);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--fx-border);
    }
    .admin-topbar-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .admin-menu-btn {
      display: none;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 44px;
      min-width: 44px;
      padding: 0 12px;
      border-radius: var(--fx-radius);
      border: 1px solid var(--fx-border-strong);
      background: var(--fx-surface);
      color: var(--fx-white);
      font: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .admin-breadcrumb {
      font-size: 13px;
      color: var(--fx-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .admin-breadcrumb strong { color: var(--fx-white); }
    .admin-topbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .admin-content {
      width: 100%;
      max-width: 1220px;
      margin: 0 auto;
      padding: 20px 20px 48px;
      min-width: 0;
    }
    .admin-sidebar-backdrop {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(5, 9, 20, 0.72);
      z-index: 40;
    }

    /* ---------- Semantic state banners ---------- */
    .fx-state {
      border-radius: var(--fx-radius);
      padding: 12px 14px;
      font-size: 13px;
      border: 1px solid var(--fx-border);
      background: var(--fx-surface-alt);
      color: var(--fx-muted);
    }
    .fx-state-error {
      background: rgba(220, 38, 38, 0.14);
      border-color: rgba(220, 38, 38, 0.45);
      color: #FCA5A5;
    }
    .fx-state-stale {
      background: rgba(234, 179, 8, 0.12);
      border-color: rgba(234, 179, 8, 0.42);
      color: #FDE047;
    }
    .fx-chart-fallback {
      margin-top: 12px;
      border: 1px solid var(--fx-border);
      border-radius: var(--fx-radius);
      background: var(--fx-bg-elevated);
      padding: 8px 12px;
    }
    .fx-chart-fallback summary {
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      color: var(--fx-blue);
      min-height: 36px;
      display: flex;
      align-items: center;
    }

    @media (max-width: 960px) {
      .admin-shell {
        grid-template-columns: minmax(0, 1fr);
      }
      .admin-menu-btn { display: inline-flex; }
      .admin-sidebar {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        width: min(290px, 86vw);
        height: 100vh;
        z-index: 50;
        transform: translateX(-105%);
        transition: transform 0.2s ease;
        box-shadow: 24px 0 60px rgba(0, 0, 0, 0.6);
      }
      .admin-shell.is-nav-open .admin-sidebar { transform: translateX(0); }
      .admin-shell.is-nav-open .admin-sidebar-backdrop { display: block; }
      .admin-topbar { padding: 10px 12px; }
      .admin-content { padding: 16px 12px 40px; }
    }
`;
