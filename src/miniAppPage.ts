/**
 * Self-contained mobile-first HTML renderer for the FAST X CASH Telegram Mini App (`/miniapp`).
 * Uses strict nonce-based CSP (zero inline styles/handlers), Telegram WebApp JS SDK native
 * navigation/haptics, full Sinhala/English/Tamil localization, and XSS-safe DOM updates.
 */
import type { Env } from "./types";
import brandIdentity from "./brandIdentity.json";
import { MINI_APP_I18N } from "./miniAppI18n";

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderMiniAppPage(env: Env, nonce: string): string {
  const botUsername = (env.BOT_USERNAME || "").trim().replace(/^@/, "");
  const channelUrl = (env.CHANNEL_URL || "").trim();
  const safeNonce = nonce.replace(/[^a-zA-Z0-9_-]/g, "");

  return `<!DOCTYPE html>
<html lang="si">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${brandIdentity.colors.background}">
<title>FAST X CASH — Mini App</title>
<script src="https://telegram.org/js/telegram-web-app.js" nonce="${safeNonce}"></script>
<style nonce="${safeNonce}">
:root {
  --bg: ${brandIdentity.colors.background};
  --surface: ${brandIdentity.colors.surface};
  --surface-2: ${brandIdentity.colors.surfaceAlt};
  --border: rgba(167, 182, 202, 0.16);
  --border-accent: rgba(40, 181, 255, 0.34);
  --text: ${brandIdentity.colors.white};
  --muted: ${brandIdentity.colors.muted};
  --accent: ${brandIdentity.colors.blue};
  --lime: ${brandIdentity.colors.lime};
  --green: ${brandIdentity.colors.positive};
  --red: ${brandIdentity.colors.negative};
  --amber: ${brandIdentity.colors.pending};
  --radius: 16px;
  --radius-sm: 11px;
  --shadow-card: 0 10px 28px rgba(0, 0, 0, 0.32);
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Sinhala", "Noto Sans Tamil", sans-serif;
  font-size: 14px;
  line-height: 1.48;
  min-height: 100vh;
  min-height: var(--tg-viewport-stable-height, 100vh);
  overflow-x: hidden;
  touch-action: manipulation;
}
body {
  background-image:
    radial-gradient(circle at 12% 0%, rgba(40, 181, 255, 0.16), transparent 44%),
    radial-gradient(circle at 92% 6%, rgba(124, 255, 43, 0.08), transparent 36%);
  background-attachment: fixed;
}
button, input, select, textarea { font-family: inherit; }
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.is-hidden { display: none !important; }
.app {
  max-width: 520px;
  margin: 0 auto;
  padding: calc(12px + env(safe-area-inset-top, 0px)) 14px calc(92px + env(safe-area-inset-bottom, 0px));
}

/* Header */
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px;
  background: linear-gradient(145deg, rgba(16, 29, 44, 0.96), rgba(23, 40, 59, 0.88));
  border: 1px solid var(--border-accent);
  border-radius: var(--radius);
  box-shadow: var(--shadow-card);
  margin-bottom: 12px;
  position: sticky;
  top: calc(6px + env(safe-area-inset-top, 0px));
  z-index: 40;
  backdrop-filter: blur(12px);
}
.brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brand-mark {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  padding: 2px;
  background: linear-gradient(135deg, rgba(40, 181, 255, 0.45), rgba(124, 255, 43, 0.35));
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.brand-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  object-fit: contain;
  display: block;
  background: var(--bg);
}
.brand-meta { min-width: 0; }
.brand-title {
  font-weight: 900;
  font-size: 15px;
  letter-spacing: 0.45px;
  font-style: italic;
  line-height: 1.15;
  white-space: nowrap;
}
.brand-title .brand-x { color: var(--lime); }
.brand-sub-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}
.brand-sub {
  font-size: 10px;
  font-weight: 700;
  color: var(--accent);
  letter-spacing: 0.9px;
  text-transform: uppercase;
}
.session-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(22, 163, 74, 0.16);
  color: #4ADE80;
}
.session-chip.guest { background: rgba(40, 181, 255, 0.16); color: var(--accent); }
.session-chip.expired { background: rgba(220, 38, 38, 0.2); color: #FCA5A5; }
.session-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.header-controls { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.lang-pills { display: flex; gap: 3px; background: rgba(5, 9, 20, 0.5); padding: 3px; border-radius: 10px; border: 1px solid var(--border); }
.lang-btn {
  background: transparent;
  color: var(--muted);
  border: none;
  border-radius: 7px;
  min-width: 30px;
  min-height: 28px;
  padding: 3px 7px;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.lang-btn.active { background: var(--accent); color: #050914; }
.icon-btn {
  min-width: 34px;
  min-height: 34px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 14px;
  padding: 0 8px;
  gap: 5px;
  font-weight: 700;
}
.icon-btn.compact { min-height: 30px; font-size: 11px; padding: 4px 9px; border-radius: 8px; }
.icon-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.spin { display: inline-block; animation: spin 0.9s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Cards & Typography */
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px;
  margin-bottom: 12px;
  box-shadow: var(--shadow-card);
}
.hero-card {
  background: linear-gradient(155deg, rgba(16, 29, 44, 0.98) 0%, rgba(23, 40, 59, 0.94) 68%, rgba(40, 181, 255, 0.14) 100%);
  border-color: var(--border-accent);
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.card-title {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.85px;
  text-transform: uppercase;
  color: var(--muted);
  margin: 0;
}
.card-sub-meta {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.hero-user-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.hero-user-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.avatar-circle {
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: linear-gradient(135deg, var(--accent), #0284C7);
  color: #050914;
  font-weight: 900;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.welcome-text {
  font-size: 17px;
  font-weight: 800;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.member-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 3px;
}
.id-chip {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.age-badge-btn {
  border: 1px solid rgba(234, 179, 8, 0.4);
  background: rgba(234, 179, 8, 0.14);
  color: #FDE68A;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
}
.age-badge-btn.verified {
  border-color: rgba(22, 163, 74, 0.45);
  background: rgba(22, 163, 74, 0.18);
  color: #4ADE80;
  cursor: default;
}

/* KPI Grids */
.stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.stats-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.stat-box {
  background: rgba(5, 9, 20, 0.42);
  border: 1px solid rgba(167, 182, 202, 0.1);
  border-radius: var(--radius-sm);
  padding: 10px 8px;
  text-align: center;
}
.stat-val {
  font-size: 18px;
  font-weight: 800;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.stat-val.pos { color: #4ADE80; }
.stat-val.neg { color: #F87171; }
.stat-val.accent { color: var(--accent); }
.stat-val.lime { color: var(--lime); }
.stat-lbl { font-size: 11px; color: var(--muted); margin-top: 2px; }
.stat-sub-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--muted);
}
.stat-sub-row b { color: var(--text); font-variant-numeric: tabular-nums; }
.form-dots { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.form-dot {
  width: 21px;
  height: 21px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.form-dot.w { background: rgba(22, 163, 74, 0.22); color: #4ADE80; border: 1px solid rgba(22, 163, 74, 0.4); }
.form-dot.l { background: rgba(220, 38, 38, 0.22); color: #F87171; border: 1px solid rgba(220, 38, 38, 0.4); }
.form-dot.v { background: rgba(167, 182, 202, 0.18); color: var(--muted); border: 1px solid var(--border); }

/* Lists & Rows */
.list { display: flex; flex-direction: column; gap: 8px; }
.row-item {
  background: var(--surface-2);
  border-radius: var(--radius-sm);
  padding: 11px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid rgba(167, 182, 202, 0.1);
  transition: border-color 0.15s, transform 0.1s;
}
.row-item.clickable { cursor: pointer; }
.row-item.clickable:active { border-color: var(--accent); transform: scale(0.99); }
.row-main { min-width: 0; flex: 1; }
.row-title {
  font-weight: 700;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.row-sub {
  font-size: 11px;
  color: var(--muted);
  margin-top: 3px;
  line-height: 1.35;
}
.row-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
.mini-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(40, 181, 255, 0.14);
  color: var(--accent);
}
.mini-tag.lime { background: rgba(124, 255, 43, 0.14); color: var(--lime); }
.mini-tag.muted { background: rgba(167, 182, 202, 0.14); color: var(--muted); }
.score-badge {
  font-size: 14px;
  font-weight: 900;
  color: var(--text);
  font-variant-numeric: tabular-nums;
  padding: 4px 9px;
  border-radius: 8px;
  background: rgba(5, 9, 20, 0.55);
  border: 1px solid var(--border);
  white-space: nowrap;
}
.odds-strip {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-top: 8px;
}
.odds-cell {
  background: rgba(5, 9, 20, 0.45);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 6px;
  text-align: center;
}
.odds-cell-lbl { font-size: 10px; color: var(--muted); }
.odds-cell-val { font-size: 13px; font-weight: 800; color: var(--lime); font-variant-numeric: tabular-nums; }
.odds-cell-book { font-size: 9px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Status Pills (icon + text + color) */
.pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}
.pill-pending { background: rgba(234, 179, 8, 0.16); color: #FACC15; border: 1px solid rgba(234, 179, 8, 0.3); }
.pill-ok { background: rgba(22, 163, 74, 0.18); color: #4ADE80; border: 1px solid rgba(22, 163, 74, 0.32); }
.pill-err { background: rgba(220, 38, 38, 0.2); color: #FCA5A5; border: 1px solid rgba(220, 38, 38, 0.36); }
.pill-info { background: rgba(40, 181, 255, 0.16); color: var(--accent); border: 1px solid rgba(40, 181, 255, 0.3); }
.pill-live { background: rgba(220, 38, 38, 0.24); color: #FCA5A5; border: 1px solid rgba(220, 38, 38, 0.5); }

/* Buttons & Chips */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: none;
  border-radius: var(--radius-sm);
  min-height: 44px;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  width: 100%;
  transition: opacity 0.15s, transform 0.1s;
}
.btn:active { transform: scale(0.985); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; }
.btn-primary { background: linear-gradient(135deg, var(--accent), #0EA5E9); color: #050914; }
.btn-lime { background: linear-gradient(135deg, var(--lime), #4ADE80); color: #050914; }
.btn-secondary { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }
.btn-danger { background: rgba(220, 38, 38, 0.18); color: #FCA5A5; border: 1px solid rgba(220, 38, 38, 0.45); }
.btn-sm { min-height: 36px; padding: 7px 11px; font-size: 12px; width: auto; }
.btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.btn-stack { display: flex; flex-direction: column; gap: 8px; }
.preset-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0 8px; }
.preset-btn {
  min-height: 38px;
  border-radius: 9px;
  border: 1px solid var(--border-accent);
  background: rgba(40, 181, 255, 0.1);
  color: var(--text);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}
.preset-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.chip-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
  margin-bottom: 10px;
  scrollbar-width: none;
}
.chip-row::-webkit-scrollbar { display: none; }
.chip {
  flex-shrink: 0;
  min-height: 32px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.chip.active { background: var(--accent); color: #050914; border-color: var(--accent); }
.seg-tabs {
  display: inline-flex;
  background: rgba(5, 9, 20, 0.5);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 2px;
  gap: 2px;
}
.seg-tab {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  padding: 4px 9px;
  border-radius: 7px;
  cursor: pointer;
}
.seg-tab.active { background: var(--accent); color: #050914; }

/* Toggles & Inputs */
.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}
.toggle-row:last-child { border-bottom: none; padding-bottom: 0; }
.toggle-info { min-width: 0; flex: 1; }
.toggle-title { font-weight: 700; font-size: 13px; }
.toggle-desc { font-size: 11px; color: var(--muted); margin-top: 2px; }
.switch {
  width: 46px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  cursor: pointer;
  background: #334155;
  position: relative;
  flex-shrink: 0;
  transition: background 0.15s;
}
.switch.on { background: var(--green); }
.switch:disabled { opacity: 0.45; cursor: not-allowed; }
.switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #FFFFFF;
  transition: transform 0.15s;
}
.switch.on::after { transform: translateX(20px); }
.field {
  width: 100%;
  background: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 11px 12px;
  font-size: 14px;
  margin-bottom: 8px;
}
.check-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  margin: 10px 0 12px;
  font-size: 12px;
  cursor: pointer;
}
.check-row input { width: 18px; height: 18px; margin-top: 1px; flex-shrink: 0; accent-color: var(--accent); }

/* Banners, Error Boxes, Empty States */
.banner {
  background: rgba(234, 179, 8, 0.13);
  border: 1px solid rgba(234, 179, 8, 0.38);
  color: #FDE68A;
  border-radius: var(--radius-sm);
  padding: 11px 12px;
  font-size: 12px;
  margin-bottom: 12px;
  line-height: 1.45;
}
.banner-danger {
  background: rgba(220, 38, 38, 0.15);
  border-color: rgba(220, 38, 38, 0.42);
  color: #FECACA;
}
.banner-info {
  background: rgba(40, 181, 255, 0.12);
  border-color: rgba(40, 181, 255, 0.34);
  color: #BAE6FD;
}
.error-box {
  background: rgba(220, 38, 38, 0.12);
  border: 1px solid rgba(220, 38, 38, 0.35);
  border-radius: var(--radius-sm);
  padding: 12px;
  text-align: center;
}
.error-box-msg { font-size: 12px; color: #FECACA; margin-bottom: 10px; }
.empty { text-align: center; color: var(--muted); padding: 18px 8px; font-size: 13px; }
.advisory-box {
  background: rgba(40, 181, 255, 0.08);
  border: 1px solid rgba(40, 181, 255, 0.25);
  border-radius: var(--radius-sm);
  padding: 11px 12px;
  font-size: 12px;
  color: var(--muted);
  margin-top: 12px;
}
.advisory-title { color: var(--accent); font-weight: 800; font-size: 11px; letter-spacing: 0.6px; margin-bottom: 4px; text-transform: uppercase; }
.disclaimer-note { font-size: 11px; color: var(--muted); text-align: center; margin: 10px 0 0; line-height: 1.45; }
.note-center { text-align: center; margin-top: 8px; }
.note-mt { margin-top: 8px; }
.note-mb { margin-bottom: 10px; }
.mt-12 { margin-top: 12px; }
.link-btn {
  background: none;
  border: none;
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 4px 2px;
}

/* Tabs & Bottom Navigation */
.tab-panel { display: none; }
.tab-panel.active { display: block; }
.nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background: rgba(5, 9, 20, 0.94);
  backdrop-filter: blur(14px);
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: space-around;
  padding: 6px 8px calc(8px + env(safe-area-inset-bottom, 0px));
  z-index: 50;
}
.nav-btn {
  background: none;
  border: none;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  cursor: pointer;
  min-width: 64px;
  min-height: 46px;
  padding: 4px 10px;
  border-radius: 12px;
  transition: color 0.15s, background 0.15s;
}
.nav-btn .ico { font-size: 18px; line-height: 1; }
.nav-btn.active { color: var(--accent); background: rgba(40, 181, 255, 0.12); }

/* Bottom Sheet Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 9, 20, 0.76);
  z-index: 100;
  display: none;
  align-items: flex-end;
  justify-content: center;
  backdrop-filter: blur(4px);
}
.modal-backdrop.open { display: flex; }
.modal-sheet {
  width: 100%;
  max-width: 520px;
  max-height: 85vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--surface);
  border-top-left-radius: 20px;
  border-top-right-radius: 20px;
  border-top: 1px solid var(--border-accent);
  padding: 14px 16px calc(18px + env(safe-area-inset-bottom, 0px));
}
.modal-handle {
  width: 40px;
  height: 4px;
  border-radius: 999px;
  background: rgba(167, 182, 202, 0.32);
  margin: 0 auto 12px;
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.modal-title { font-weight: 800; font-size: 16px; line-height: 1.3; }
.modal-body { font-size: 13px; color: var(--muted); margin: 8px 0 12px; line-height: 1.5; }
.timeline { border-left: 2px solid var(--border); margin: 12px 0 14px 8px; padding-left: 15px; }
.tl-step { position: relative; margin-bottom: 13px; }
.tl-dot {
  position: absolute;
  left: -22px;
  top: 3px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--muted);
}
.tl-dot.done { background: var(--green); }
.tl-dot.pending { background: var(--amber); }
.tl-dot.err { background: var(--red); }
.msg-list { margin: 10px 0; display: flex; flex-direction: column; gap: 8px; }
.msg-bubble {
  background: var(--surface-2);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  border: 1px solid var(--border);
  word-break: break-word;
}
.msg-bubble.admin { border-left: 3px solid var(--accent); }
.msg-meta { font-size: 11px; color: var(--muted); margin-bottom: 4px; }

/* Toast */
.toast {
  position: fixed;
  top: calc(14px + env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100vw - 28px);
  background: #0F172A;
  color: #FFFFFF;
  border: 1px solid var(--accent);
  padding: 9px 15px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  z-index: 200;
  display: none;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
  text-align: center;
}
.toast.show { display: block; }
.toast.toast-err { border-color: var(--red); color: #FECACA; }
.toast.toast-ok { border-color: var(--green); color: #BBF7D0; }

/* Responsive adjustments */
@media (max-width: 359px) {
  .app { padding-left: 10px; padding-right: 10px; }
  .brand-title { font-size: 13px; }
  .preset-grid { grid-template-columns: 1fr 1fr; }
  .btn-grid { grid-template-columns: 1fr; }
}
@media (min-width: 440px) {
  .stats-grid { grid-template-columns: repeat(4, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .spin { animation: none; }
  * { transition: none !important; }
}
</style>
</head>
<body>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<div class="app">
  <header class="header">
    <div class="brand">
      <div class="brand-mark">
        <img class="brand-icon" src="/favicon-64.png" alt="Fast X Cash" width="34" height="34">
      </div>
      <div class="brand-meta">
        <div class="brand-title" translate="no">FAST <span class="brand-x">X</span> CASH</div>
        <div class="brand-sub-row">
          <span class="brand-sub" data-i18n="brandSub">MINI APP</span>
          <span class="session-chip guest" id="sessionChip"><span class="session-dot"></span><span id="sessionChipText">Guest</span></span>
        </div>
      </div>
    </div>
    <div class="header-controls">
      <div class="lang-pills" role="group" aria-label="Language">
        <button type="button" class="lang-btn" data-lang="si" aria-pressed="true">SI</button>
        <button type="button" class="lang-btn" data-lang="en" aria-pressed="false">EN</button>
        <button type="button" class="lang-btn" data-lang="ta" aria-pressed="false">TA</button>
      </div>
      <button type="button" class="icon-btn" id="globalRefreshBtn" aria-label="Refresh">↻</button>
    </div>
  </header>

  <div id="authNotice" class="banner banner-info is-hidden" role="status" aria-live="polite"></div>
  <div id="homeRestrictionBanner" class="banner banner-danger is-hidden" role="alert"></div>

  <!-- TAB 1: HOME -->
  <section class="tab-panel active" id="tab-home" role="tabpanel" aria-labelledby="nav-home">
    <div class="card hero-card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="accountOverview">ACCOUNT OVERVIEW</h2>
        <span class="card-sub-meta" id="homeLastUpdated"></span>
      </div>
      <div class="hero-user-row">
        <div class="hero-user-left">
          <div class="avatar-circle" id="userAvatar" aria-hidden="true">FX</div>
          <div class="row-main">
            <div class="welcome-text" id="welcomeText" data-i18n="loadingLabel">Loading...</div>
            <div class="member-meta-row">
              <span class="id-chip" id="memberMetaText"></span>
              <button type="button" class="age-badge-btn is-hidden" id="ageStatusBadge"></button>
            </div>
          </div>
        </div>
      </div>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val accent" id="statPending">—</div><div class="stat-lbl" data-i18n="pendingReq">Pending</div></div>
        <div class="stat-box"><div class="stat-val" id="statTickets">—</div><div class="stat-lbl" data-i18n="openTickets">Tickets</div></div>
        <div class="stat-box"><div class="stat-val pos" id="statWinRate">—</div><div class="stat-lbl" data-i18n="winRate30d">30D Win</div></div>
        <div class="stat-box"><div class="stat-val lime" id="statRoi30d">—</div><div class="stat-lbl" data-i18n="roi30d">30D ROI</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="quickActions">QUICK ACTIONS</h2>
      </div>
      <div class="btn-grid">
        <button type="button" class="btn btn-primary" id="quickDepositBtn" data-i18n="depositBtn">💳 Deposit</button>
        <button type="button" class="btn btn-secondary" id="quickWithdrawBtn" data-i18n="withdrawBtn">💸 Withdraw</button>
      </div>
      <div class="mt-12 is-hidden" id="channelBtnWrap">
        <button type="button" class="btn btn-secondary btn-sm" id="openChannelBtn" data-i18n="channelBtn">📣 Official Channel</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="recentActivity">RECENT ACTIVITY</h2>
        <button type="button" class="link-btn" id="viewAllTxBtn" data-i18n="viewAllTx">View All</button>
      </div>
      <div id="homeAccountError" class="is-hidden"></div>
      <div class="list" id="homeRecentList"><div class="empty" data-i18n="loadingLabel">Loading...</div></div>
    </div>
  </section>

  <!-- TAB 2: SPORTS -->
  <section class="tab-panel" id="tab-sports" role="tabpanel" aria-labelledby="nav-sports">
    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="sportsPerf">SPORTS PERFORMANCE</h2>
        <div class="seg-tabs" role="tablist" aria-label="Performance window">
          <button type="button" class="seg-tab active" role="tab" aria-selected="true" data-perf-window="days30" data-i18n="window30d">30 Days</button>
          <button type="button" class="seg-tab" role="tab" aria-selected="false" data-perf-window="days7" data-i18n="window7d">7 Days</button>
        </div>
      </div>
      <div class="stats-grid-3">
        <div class="stat-box"><div class="stat-val pos" id="spWinRate">—</div><div class="stat-lbl" data-i18n="winRateLbl">Win Rate</div></div>
        <div class="stat-box"><div class="stat-val lime" id="spRoi">—</div><div class="stat-lbl" data-i18n="simRoiLbl">Sim. ROI</div></div>
        <div class="stat-box"><div class="stat-val accent" id="spRecord">—</div><div class="stat-lbl" data-i18n="recordLbl">W / L</div></div>
      </div>
      <div class="stat-sub-row">
        <span><span data-i18n="netUnitsLbl">Net Units</span>: <b id="spNetUnits">—</b></span>
        <span><span data-i18n="avgOddsLbl">Avg Odds</span>: <b id="spAvgOdds">—</b></span>
      </div>
      <div class="stat-sub-row">
        <span data-i18n="recentFormLbl">Recent Form</span>
        <div class="form-dots" id="spRecentForm"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="todayPicks">DAILY MATCH PICKS</h2>
        <button type="button" class="icon-btn compact" id="refreshSportsBtn">↻ <span data-i18n="refreshBtn">Refresh</span></button>
      </div>
      <div class="chip-row" id="sportFilterChips" role="tablist"></div>
      <div id="sportsErrorBox" class="is-hidden"></div>
      <div class="list" id="sportsTipsList"><div class="empty" data-i18n="loadingLabel">Loading...</div></div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="bestOddsTitle">BEST ODDS COMPARISON</h2>
      </div>
      <div class="list" id="sportsOddsList"><div class="empty" data-i18n="loadingLabel">Loading...</div></div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="liveScores">LIVE MATCH CENTRE</h2>
      </div>
      <div class="list" id="sportsLiveList"><div class="empty" data-i18n="loadingLabel">Loading...</div></div>
    </div>
  </section>

  <!-- TAB 3: CASHIER -->
  <section class="tab-panel" id="tab-cashier" role="tabpanel" aria-labelledby="nav-cashier">
    <div id="restrictionBanner" class="banner banner-danger is-hidden" role="alert"></div>
    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="cashierActions">CASHIER CENTRE</h2>
      </div>
      <div class="btn-grid">
        <button type="button" class="btn btn-primary" id="cashierDepBtn" data-i18n="depositBtn">💳 Deposit</button>
        <button type="button" class="btn btn-secondary" id="cashierWdBtn" data-i18n="withdrawBtn">💸 Withdraw</button>
      </div>
      <div class="row-sub note-mt" data-i18n="quickAmountsTitle">QUICK DEPOSIT PRESETS</div>
      <div class="preset-grid" id="depositPresetGrid">
        <button type="button" class="preset-btn" data-preset-lkr="2500">LKR 2,500</button>
        <button type="button" class="preset-btn" data-preset-lkr="5000">LKR 5,000</button>
        <button type="button" class="preset-btn" data-preset-lkr="10000">LKR 10,000</button>
      </div>
      <div class="row-sub note-center" id="limitsNote"></div>
      <div class="row-sub note-center is-hidden" id="personalLimitBadge"></div>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <h2 class="card-title" data-i18n="txHistory">TRANSACTION TRACKER</h2>
          <div class="card-sub-meta" id="txLastUpdated"></div>
        </div>
        <button type="button" class="icon-btn compact" id="refreshTxBtn">↻ <span data-i18n="refreshBtn">Refresh</span></button>
      </div>
      <div class="chip-row" id="txFilterChips" role="tablist">
        <button type="button" class="chip active" role="tab" aria-selected="true" data-tx-filter="ALL" id="txChipAll"></button>
        <button type="button" class="chip" role="tab" aria-selected="false" data-tx-filter="PENDING" id="txChipPending"></button>
        <button type="button" class="chip" role="tab" aria-selected="false" data-tx-filter="APPROVED" id="txChipApproved"></button>
        <button type="button" class="chip" role="tab" aria-selected="false" data-tx-filter="REJECTED" id="txChipRejected"></button>
      </div>
      <div id="txErrorBox" class="is-hidden"></div>
      <div class="list" id="cashierTxList"><div class="empty" data-i18n="loadingLabel">Loading...</div></div>
      <div class="row-sub note-center is-hidden" id="autoRefreshNote" data-i18n="autoRefreshNote">Pending statuses auto-refresh every 30s</div>
    </div>
  </section>

  <!-- TAB 4: PROFILE -->
  <section class="tab-panel" id="tab-profile" role="tabpanel" aria-labelledby="nav-profile">
    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="refSummary">REFERRAL SUMMARY</h2>
      </div>
      <div class="stats-grid note-mb">
        <div class="stat-box"><div class="stat-val accent" id="refTotal">0</div><div class="stat-lbl" data-i18n="totalRefs">Total Referrals</div></div>
        <div class="stat-box"><div class="stat-val pos" id="refActive">0</div><div class="stat-lbl" data-i18n="activeRefs">Active</div></div>
      </div>
      <div class="btn-grid">
        <button type="button" class="btn btn-secondary" id="copyRefBtn" data-i18n="copyRefLink">📋 Copy Referral Link</button>
        <button type="button" class="btn btn-primary" id="shareRefBtn" data-i18n="shareRefLink">📤 Share in Telegram</button>
      </div>
      <div class="row-sub note-mt" data-i18n="refPrivacy">Other users' personal details and financial activity are never disclosed.</div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="supportTickets">SUPPORT CENTRE</h2>
        <button type="button" class="icon-btn compact" id="refreshTicketsBtn">↻ <span data-i18n="refreshBtn">Refresh</span></button>
      </div>
      <div class="list note-mb" id="profileTicketsList"><div class="empty" data-i18n="loadingLabel">Loading...</div></div>
      <button type="button" class="btn btn-primary" id="openNewTicketBtn" data-i18n="newTicketBtn">➕ New Support Ticket</button>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="notifSafety">NOTIFICATIONS &amp; SAFETY</h2>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <div class="toggle-title" data-i18n="ageTitle">18+ Age Confirmation</div>
          <div class="toggle-desc" id="ageDesc" data-i18n="ageDesc">Required for sports &amp; cashier services</div>
        </div>
        <button type="button" class="switch" id="swAge" role="switch" aria-checked="false" aria-label="18+ confirmation"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <div class="toggle-title" data-i18n="txNotif">Transaction Updates</div>
          <div class="toggle-desc" data-i18n="txNotifDesc">Deposit &amp; withdrawal approvals</div>
        </div>
        <button type="button" class="switch" id="swTx" role="switch" aria-checked="true" aria-label="Transaction notifications"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <div class="toggle-title" data-i18n="supNotif">Support Replies</div>
          <div class="toggle-desc" data-i18n="supNotifDesc">Responses to your tickets</div>
        </div>
        <button type="button" class="switch" id="swSup" role="switch" aria-checked="true" aria-label="Support notifications"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <div class="toggle-title" data-i18n="sportNotif">Sports Updates</div>
          <div class="toggle-desc" data-i18n="sportNotifDesc">Optional tips &amp; results alerts</div>
        </div>
        <button type="button" class="switch" id="swSports" role="switch" aria-checked="false" aria-label="Sports notifications"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <div class="toggle-title" data-i18n="promoNotif">Promotional Messages</div>
          <div class="toggle-desc" id="promoDesc" data-i18n="promoNotifDesc">Optional marketing (Off by default)</div>
        </div>
        <button type="button" class="switch" id="swPromo" role="switch" aria-checked="false" aria-label="Promotional notifications"></button>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2 class="card-title" data-i18n="rgControlsTitle">RESPONSIBLE GAMING CONTROLS</h2>
      </div>
      <div class="toggle-row">
        <div class="toggle-info">
          <div class="toggle-title" data-i18n="depositLimitTitle">Personal Deposit Cap</div>
          <div class="toggle-desc" id="depositLimitValue" data-i18n="depositLimitUnset">Not set</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="setDepositLimitBtn" data-i18n="depositLimitSetBtn">Set Cap</button>
      </div>
      <div class="btn-grid mt-12">
        <button type="button" class="btn btn-secondary" id="cool24Btn" data-i18n="cool24Btn">⏸ 24h Break</button>
        <button type="button" class="btn btn-secondary" id="cool7dBtn" data-i18n="cool7dBtn">⏸ 7d Break</button>
      </div>
      <div class="mt-12">
        <button type="button" class="btn btn-danger" id="selfExcludeBtn" data-i18n="selfExcludeBtn">🛑 Self-Exclude</button>
      </div>
      <div class="advisory-box">
        <div class="advisory-title" data-i18n="securityAdvisoryTitle">SECURITY REMINDER</div>
        <div data-i18n="securityAdvisoryBody">Never share bank passwords, PINs, OTPs, card numbers, or 1xBet credentials with anyone.</div>
      </div>
      <p class="disclaimer-note" data-i18n="rgDisclaimer">18+ only. Never wager money you cannot afford to lose.</p>
    </div>
  </section>
</div>

<!-- Bottom Navigation -->
<nav class="nav" role="tablist" aria-label="Mini App navigation">
  <button type="button" class="nav-btn active" id="nav-home" role="tab" aria-selected="true" aria-controls="tab-home" data-tab="home"><span class="ico" aria-hidden="true">🏠</span><span data-i18n="navHome">Home</span></button>
  <button type="button" class="nav-btn" id="nav-sports" role="tab" aria-selected="false" aria-controls="tab-sports" data-tab="sports"><span class="ico" aria-hidden="true">⚽</span><span data-i18n="navSports">Sports</span></button>
  <button type="button" class="nav-btn" id="nav-cashier" role="tab" aria-selected="false" aria-controls="tab-cashier" data-tab="cashier"><span class="ico" aria-hidden="true">💳</span><span data-i18n="navCashier">Cashier</span></button>
  <button type="button" class="nav-btn" id="nav-profile" role="tab" aria-selected="false" aria-controls="tab-profile" data-tab="profile"><span class="ico" aria-hidden="true">👤</span><span data-i18n="navProfile">Profile</span></button>
</nav>

<!-- Reusable Bottom Sheet Modal -->
<div class="modal-backdrop" id="modalBackdrop" role="dialog" aria-modal="true" aria-hidden="true">
  <div class="modal-sheet" id="modalSheet"></div>
</div>

<script nonce="${safeNonce}">
(function() {
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (typeof tg.setHeaderColor === "function") tg.setHeaderColor(${safeInlineJson(brandIdentity.colors.background)});
      if (typeof tg.setBackgroundColor === "function") tg.setBackgroundColor(${safeInlineJson(brandIdentity.colors.background)});
    } catch (_) {}
  }

  const FALLBACK_BOT = ${safeInlineJson(botUsername)};
  const FALLBACK_CHANNEL = ${safeInlineJson(channelUrl)};
  const I18N = ${safeInlineJson(MINI_APP_I18N)};
  const initData = tg && tg.initData ? tg.initData : "";
  const API_TIMEOUT_MS = 12000;
  const AUTO_REFRESH_MS = 30000;

  const state = {
    lang: "si",
    activeTab: "home",
    tabHistory: [],
    modalOpen: false,
    activeTxModalId: null,
    activeTxModalKind: null,
    bootstrap: null,
    sports: null,
    perfWindow: "days30",
    sportFilter: "all",
    txFilter: "ALL",
    sessionExpired: false,
    txLoading: false,
    sportsLoading: false,
    lastTxStatuses: new Map(),
    autoRefreshTimer: null,
    toastTimer: null,
  };

  function tr(key, vars) {
    const dict = I18N[state.lang] || I18N.en;
    let out = dict[key] || I18N.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        out = out.replace(new RegExp("\\\\{" + k + "\\\\}", "g"), String(v == null ? "" : v));
      }
    }
    return out;
  }

  function haptic(type, val) {
    if (!tg || !tg.HapticFeedback) return;
    try {
      if (type === "select" && typeof tg.HapticFeedback.selectionChanged === "function") {
        tg.HapticFeedback.selectionChanged();
      } else if (type === "impact" && typeof tg.HapticFeedback.impactOccurred === "function") {
        tg.HapticFeedback.impactOccurred(val || "light");
      } else if (type === "notify" && typeof tg.HapticFeedback.notificationOccurred === "function") {
        tg.HapticFeedback.notificationOccurred(val || "success");
      }
    } catch (_) {}
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "class") node.className = String(v);
        else if (k === "text") node.textContent = String(v);
        else if (k === "disabled") node.disabled = Boolean(v);
        else if (k === "value") node.value = String(v);
        else if (k === "checked") node.checked = Boolean(v);
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const child of children) {
        if (child != null) node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  function showToast(msg, tone) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "toast show" + (tone === "err" ? " toast-err" : tone === "ok" ? " toast-ok" : "");
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      t.classList.remove("show");
    }, 2800);
  }

  function formatSlt(isoOrSql, timeOnly) {
    if (!isoOrSql) return "";
    try {
      const normalized = typeof isoOrSql === "string" && /^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}/.test(isoOrSql)
        ? isoOrSql.replace(" ", "T") + "Z"
        : isoOrSql;
      const d = new Date(normalized);
      if (Number.isNaN(d.getTime())) return String(isoOrSql);
      if (timeOnly) {
        return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Colombo" }) + " SLT";
      }
      return d.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Colombo",
      }) + " SLT";
    } catch (_) {
      return String(isoOrSql);
    }
  }

  function formatLkr(val) {
    const n = Number(val || 0);
    return "LKR " + (Number.isFinite(n) ? n.toLocaleString("en-US") : "0");
  }

  function localizedStatus(rawStatus) {
    const s = String(rawStatus || "PENDING").toUpperCase();
    const map = {
      PENDING: { icon: "⏳", label: tr("statusPending"), cls: "pill-pending" },
      APPROVED: { icon: "✓", label: tr("statusApproved"), cls: "pill-ok" },
      REJECTED: { icon: "✕", label: tr("statusRejected"), cls: "pill-err" },
      WON: { icon: "✓", label: tr("statusWon"), cls: "pill-ok" },
      LOST: { icon: "✕", label: tr("statusLost"), cls: "pill-err" },
      VOID: { icon: "⊘", label: tr("statusVoid"), cls: "pill-info" },
      PARTIAL: { icon: "◐", label: tr("statusPartial"), cls: "pill-pending" },
      OPEN: { icon: "●", label: tr("statusOpen"), cls: "pill-pending" },
      ANSWERED: { icon: "💬", label: tr("statusAnswered"), cls: "pill-info" },
      CLOSED: { icon: "✓", label: tr("statusClosed"), cls: "pill-ok" },
      LIVE: { icon: "🔴", label: tr("statusLive"), cls: "pill-live" },
      "FULL TIME": { icon: "🏁", label: tr("statusFullTime"), cls: "pill-ok" },
      FT: { icon: "🏁", label: tr("statusFullTime"), cls: "pill-ok" },
      UPCOMING: { icon: "🕒", label: tr("statusUpcoming"), cls: "pill-info" },
    };
    return map[s] || { icon: "•", label: s, cls: "pill-pending" };
  }

  function statusPill(rawStatus) {
    const info = localizedStatus(rawStatus);
    return el("span", { class: "pill " + info.cls, text: info.icon + " " + info.label });
  }

  function syncSessionChip() {
    const chip = document.getElementById("sessionChip");
    const txt = document.getElementById("sessionChipText");
    chip.classList.remove("guest", "expired");
    if (state.sessionExpired) {
      chip.classList.add("expired");
      txt.textContent = tr("sessionExpired");
    } else if (!initData) {
      chip.classList.add("guest");
      txt.textContent = tr("sessionGuest");
    } else {
      txt.textContent = tr("sessionLive");
    }
  }

  function syncTelegramBackButton() {
    if (!tg || !tg.BackButton) return;
    try {
      if (state.modalOpen || state.activeTab !== "home") {
        tg.BackButton.show();
      } else {
        tg.BackButton.hide();
      }
    } catch (_) {}
  }

  function switchTab(target, pushHistory) {
    if (!["home", "sports", "cashier", "profile"].includes(target)) return;
    if (pushHistory !== false && state.activeTab !== target) {
      state.tabHistory.push(state.activeTab);
      if (state.tabHistory.length > 10) state.tabHistory.shift();
    }
    state.activeTab = target;
    document.querySelectorAll(".nav-btn").forEach((b) => {
      const active = b.getAttribute("data-tab") === target;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === "tab-" + target);
    });
    haptic("select");
    syncTelegramBackButton();
  }

  function openModal(contentNode, opts) {
    const sheet = document.getElementById("modalSheet");
    const handle = el("div", { class: "modal-handle", "aria-hidden": "true" });
    sheet.replaceChildren(handle, contentNode);
    const backdrop = document.getElementById("modalBackdrop");
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    state.modalOpen = true;
    state.activeTxModalId = opts && opts.txId != null ? opts.txId : null;
    state.activeTxModalKind = opts && opts.txKind ? opts.txKind : null;
    syncTelegramBackButton();
  }

  function closeModal() {
    const backdrop = document.getElementById("modalBackdrop");
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
    state.modalOpen = false;
    state.activeTxModalId = null;
    state.activeTxModalKind = null;
    syncTelegramBackButton();
  }

  if (tg && tg.BackButton && typeof tg.BackButton.onClick === "function") {
    try {
      tg.BackButton.onClick(() => {
        if (state.modalOpen) {
          closeModal();
        } else if (state.tabHistory.length > 0) {
          switchTab(state.tabHistory.pop(), false);
        } else if (state.activeTab !== "home") {
          switchTab("home", false);
        }
      });
    } catch (_) {}
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.modalOpen) closeModal();
  });

  document.getElementById("modalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  });

  async function api(path, opts) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), API_TIMEOUT_MS) : null;
    const headers = Object.assign({ "X-Telegram-Init-Data": initData }, (opts && opts.headers) || {});
    if (opts && opts.body) headers["Content-Type"] = "application/json";
    try {
      const res = await fetch(path, Object.assign({}, opts, { headers, signal: controller ? controller.signal : undefined }));
      const data = await res.json().catch(() => ({ ok: false, error: "Invalid server response" }));
      if (!res.ok) {
        const err = new Error(data.error || ("HTTP " + res.status));
        err.status = res.status;
        err.code = data.code || null;
        if (res.status === 401 && data.code === "SESSION_EXPIRED") {
          state.sessionExpired = true;
          renderAuthNotice();
          syncSessionChip();
        }
        throw err;
      }
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") {
        const timeoutErr = new Error(tr("networkTimeoutError"));
        timeoutErr.code = "TIMEOUT";
        throw timeoutErr;
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function friendlyApiError(err, fallbackKey) {
    if (!err) return tr(fallbackKey);
    if (err.status === 429 || err.code === "RATE_LIMITED") return tr("rateLimitedError");
    if (err.code === "SESSION_EXPIRED" || err.status === 401) return tr("sessionExpiredNotice");
    if (err.code === "TIMEOUT") return tr("networkTimeoutError");
    return err.message || tr(fallbackKey);
  }

  function renderErrorCard(containerId, message, onRetry) {
    const host = document.getElementById(containerId);
    if (!host) return;
    if (!message) {
      host.classList.add("is-hidden");
      host.replaceChildren();
      return;
    }
    host.classList.remove("is-hidden");
    host.replaceChildren(
      el("div", { class: "error-box", role: "alert" }, [
        el("div", { class: "error-box-msg", text: message }),
        el("button", { type: "button", class: "btn btn-secondary btn-sm", text: tr("retryBtn"), onclick: onRetry }),
      ])
    );
  }

  function renderAuthNotice() {
    const notice = document.getElementById("authNotice");
    if (state.sessionExpired) {
      notice.className = "banner banner-danger";
      notice.textContent = tr("sessionExpiredNotice");
      return;
    }
    if (!initData) {
      notice.className = "banner banner-info";
      notice.textContent = tr("guestNotice");
      return;
    }
    notice.classList.add("is-hidden");
  }

  function applyLang(lang) {
    state.lang = I18N[lang] ? lang : "si";
    document.documentElement.lang = state.lang;
    try { localStorage.setItem("fxc_miniapp_lang", state.lang); } catch (_) {}
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (key) node.textContent = tr(key);
    });
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      const on = btn.getAttribute("data-lang") === state.lang;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    syncSessionChip();
    renderAuthNotice();
    if (state.bootstrap) renderBootstrapUI();
    else renderGuestHeader();
    if (state.sports) renderSportsUI();
  }

  function renderGuestHeader() {
    document.getElementById("welcomeText").textContent = tr("guestWelcome");
    document.getElementById("userAvatar").textContent = "FX";
    document.getElementById("memberMetaText").textContent = "";
    document.getElementById("ageStatusBadge").classList.add("is-hidden");
    renderTxFilterChips({ total: 0, pending: 0, approved: 0, rejected: 0 });
    renderTxList("homeRecentList", [], false);
    renderTxList("cashierTxList", [], false);
    const tkBox = document.getElementById("profileTicketsList");
    tkBox.replaceChildren(el("div", { class: "empty", text: tr("noTickets") }));
  }

  function openBotDeepLink(startParam) {
    const bot = (state.bootstrap && state.bootstrap.bot && state.bootstrap.bot.username) || FALLBACK_BOT;
    if (!bot) {
      showToast(tr("openFromTelegramHint"), "err");
      return;
    }
    haptic("impact", "light");
    const url = "https://t.me/" + bot + (startParam ? ("?start=" + encodeURIComponent(startParam)) : "");
    if (tg && typeof tg.openTelegramLink === "function") {
      tg.openTelegramLink(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  function openExternalTelegramUrl(url) {
    if (!url) return;
    haptic("impact", "light");
    if (tg && typeof tg.openTelegramLink === "function" && /^https:\\/\\/t\\.me\\//i.test(url)) {
      tg.openTelegramLink(url);
    } else if (tg && typeof tg.openLink === "function") {
      tg.openLink(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  function handleDepositAction(startParam) {
    if (state.bootstrap && state.bootstrap.depositRestriction && state.bootstrap.depositRestriction.restricted) {
      haptic("notify", "warning");
      showToast(tr("depositPausedNote"), "err");
      return;
    }
    if (initData && state.bootstrap && state.bootstrap.safety && !state.bootstrap.safety.ageConfirmed) {
      haptic("notify", "warning");
      openAgeConfirmModal(() => openBotDeepLink(startParam || "dep"));
      return;
    }
    openBotDeepLink(startParam || "dep");
  }

  function renderRestrictionBanners(restriction) {
    const targets = [document.getElementById("restrictionBanner"), document.getElementById("homeRestrictionBanner")];
    const restricted = Boolean(restriction && restriction.restricted);
    let text = "";
    if (restricted) {
      text = restriction.reason === "self_excluded"
        ? tr("restrictionSelfExcluded")
        : tr("restrictionCoolingOff", { until: formatSlt(restriction.until) || (restriction.until || "") });
    }
    targets.forEach((b) => {
      if (!b) return;
      b.classList.toggle("is-hidden", !restricted);
      b.textContent = text;
    });
    const depButtons = [
      document.getElementById("quickDepositBtn"),
      document.getElementById("cashierDepBtn"),
      ...Array.from(document.querySelectorAll("[data-preset-lkr]")),
    ];
    depButtons.forEach((btn) => {
      if (!btn) return;
      btn.disabled = restricted;
    });
  }

  function renderTxFilterChips(summary) {
    const s = summary || { total: 0, pending: 0, approved: 0, rejected: 0 };
    document.getElementById("txChipAll").textContent = tr("txFilterAll") + " (" + (s.total || 0) + ")";
    document.getElementById("txChipPending").textContent = tr("txFilterPending") + " (" + (s.pending || 0) + ")";
    document.getElementById("txChipApproved").textContent = tr("txFilterApproved") + " (" + (s.approved || 0) + ")";
    document.getElementById("txChipRejected").textContent = tr("txFilterRejected") + " (" + (s.rejected || 0) + ")";
    document.querySelectorAll("[data-tx-filter]").forEach((btn) => {
      const active = btn.getAttribute("data-tx-filter") === state.txFilter;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function openTxTimeline(tx) {
    const status = String(tx.status || "PENDING").toUpperCase();
    const kindLabel = tx.kind === "DEPOSIT" ? tr("depositKind") : tr("withdrawalKind");
    const statusInfo = localizedStatus(status);
    const tl = el("div", { class: "timeline" }, [
      el("div", { class: "tl-step" }, [
        el("div", { class: "tl-dot done" }),
        el("div", { class: "row-title", text: tr("tlSubmitted") }),
        el("div", { class: "row-sub", text: formatSlt(tx.createdAt) || tr("tlRecorded") }),
      ]),
      ...(tx.kind === "DEPOSIT" && tx.hasReceipt ? [el("div", { class: "tl-step" }, [
        el("div", { class: "tl-dot done" }),
        el("div", { class: "row-title", text: tr("tlReceiptReceived") }),
        el("div", { class: "row-sub", text: tr("tlReceiptVerified") }),
      ])] : []),
      el("div", { class: "tl-step" }, [
        el("div", { class: "tl-dot " + (status === "APPROVED" ? "done" : status === "REJECTED" ? "err" : "pending") }),
        el("div", {
          class: "row-title",
          text: status === "PENDING" ? tr("tlPendingReview") : tr("tlFinalDecision", { status: statusInfo.label }),
        }),
        el("div", {
          class: "row-sub",
          text: tx.rejectionReason
            ? tr("tlReasonPrefix", { reason: tx.rejectionReason })
            : (formatSlt(tx.updatedAt) || tr("tlAwaitingAdmin")),
        }),
      ]),
    ]);

    const refreshModalBtn = el("button", {
      type: "button",
      class: "btn btn-primary",
      text: tr("tlRefreshStatus"),
      disabled: !initData,
      onclick: async () => {
        refreshModalBtn.disabled = true;
        refreshModalBtn.textContent = tr("refreshing");
        await refreshTransactions(false);
        const latest = ((state.bootstrap && state.bootstrap.transactions) || []).find(
          (item) => item.id === tx.id && item.kind === tx.kind
        );
        if (latest && state.modalOpen) openTxTimeline(latest);
        else refreshModalBtn.disabled = false;
      },
    });

    const reportBtn = el("button", {
      type: "button",
      class: "btn btn-secondary",
      text: tr("tlReportIssue"),
      disabled: !initData,
      onclick: () => {
        openNewTicketModal({
          category: tx.kind === "DEPOSIT" ? "DEPOSIT" : "WITHDRAWAL",
          subject: (tx.kind === "DEPOSIT" ? "Deposit #" : "Withdrawal #") + tx.id,
        });
      },
    });

    const box = el("div", null, [
      el("div", { class: "modal-head" }, [
        el("div", { class: "modal-title", text: kindLabel + " #" + tx.id }),
        statusPill(status),
      ]),
      el("div", { class: "row-sub", text: formatLkr(tx.amount) + " · " + (tx.paymentMethod || "—") }),
      tl,
      el("div", { class: "btn-stack" }, [
        el("div", { class: "btn-grid" }, [refreshModalBtn, reportBtn]),
        el("button", { type: "button", class: "btn btn-secondary", text: tr("closeBtn"), onclick: closeModal }),
      ]),
    ]);
    openModal(box, { txId: tx.id, txKind: tx.kind });
  }

  function renderTxList(containerId, items, filteredEmpty) {
    const box = document.getElementById(containerId);
    if (!items || !items.length) {
      box.replaceChildren(el("div", { class: "empty", text: filteredEmpty ? tr("noFilteredTransactions") : tr("noTransactions") }));
      return;
    }
    box.replaceChildren(...items.map((tx) => {
      const icon = tx.kind === "DEPOSIT" ? "💳" : "💸";
      const kindLabel = tx.kind === "DEPOSIT" ? tr("depositKind") : tr("withdrawalKind");
      const tags = [el("span", { class: "mini-tag muted", text: tx.paymentMethod || "—" })];
      if (tx.kind === "DEPOSIT" && tx.hasReceipt) {
        tags.push(el("span", { class: "mini-tag", text: "📎 " + tr("receiptAttached") }));
      }
      return el("div", {
        class: "row-item clickable",
        role: "button",
        tabindex: "0",
        onclick: () => { haptic("impact", "light"); openTxTimeline(tx); },
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTxTimeline(tx); } },
      }, [
        el("div", { class: "row-main" }, [
          el("div", { class: "row-title", text: icon + " " + kindLabel + " #" + tx.id + " · " + formatLkr(tx.amount) }),
          el("div", { class: "row-sub", text: formatSlt(tx.createdAt) || "—" }),
          el("div", { class: "row-tags" }, tags),
        ]),
        statusPill(tx.status),
      ]);
    }));
  }

  function renderCashierTransactions() {
    const allTx = (state.bootstrap && state.bootstrap.transactions) || [];
    const summary = (state.bootstrap && state.bootstrap.transactionsSummary) || {
      total: allTx.length,
      pending: allTx.filter((t) => t.status === "PENDING").length,
      approved: allTx.filter((t) => t.status === "APPROVED").length,
      rejected: allTx.filter((t) => t.status === "REJECTED").length,
    };
    document.getElementById("statPending").textContent = String(summary.pending || 0);
    renderTxFilterChips(summary);
    const filtered = state.txFilter === "ALL"
      ? allTx
      : allTx.filter((tx) => String(tx.status || "").toUpperCase() === state.txFilter);
    renderTxList("homeRecentList", allTx.slice(0, 4), false);
    renderTxList("cashierTxList", filtered, state.txFilter !== "ALL" && allTx.length > 0);
    const hasPending = summary.pending > 0 && Boolean(initData) && !state.sessionExpired;
    document.getElementById("autoRefreshNote").classList.toggle("is-hidden", !hasPending);
    scheduleAutoRefresh(hasPending);
  }

  function scheduleAutoRefresh(shouldPoll) {
    if (state.autoRefreshTimer) {
      clearInterval(state.autoRefreshTimer);
      state.autoRefreshTimer = null;
    }
    if (!shouldPoll) return;
    state.autoRefreshTimer = setInterval(() => {
      if (document.visibilityState === "visible" && initData && !state.sessionExpired) {
        refreshTransactions(true);
      }
    }, AUTO_REFRESH_MS);
  }

  function recordAndNotifyTxChanges(transactions, silent) {
    const prev = state.lastTxStatuses;
    const isInitial = prev.size === 0;
    const nextMap = new Map();
    for (const tx of transactions || []) {
      const key = tx.kind + ":" + tx.id;
      const curStatus = String(tx.status || "PENDING").toUpperCase();
      nextMap.set(key, curStatus);
      if (!isInitial && prev.has(key) && prev.get(key) !== curStatus) {
        const info = localizedStatus(curStatus);
        haptic("notify", curStatus === "APPROVED" ? "success" : curStatus === "REJECTED" ? "error" : "warning");
        showToast(tr("txStatusChanged", { id: tx.id, status: info.label }), curStatus === "APPROVED" ? "ok" : "err");
      }
    }
    state.lastTxStatuses = nextMap;
    if (!silent && !isInitial) {
      // toast handled by caller if no specific transition toast fired
    }
  }

  async function refreshTransactions(silent) {
    if (!initData || state.txLoading) return;
    state.txLoading = true;
    const btn = document.getElementById("refreshTxBtn");
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    try {
      const res = await api("/api/miniapp/transactions?limit=20");
      renderErrorCard("txErrorBox", null);
      if (!state.bootstrap) state.bootstrap = { transactions: [], tickets: [], safety: {}, referrals: {}, limits: { min: 1000, max: 500000 }, user: {} };
      state.bootstrap.transactions = res.transactions || [];
      state.bootstrap.transactionsSummary = res.summary;
      if (res.depositRestriction) state.bootstrap.depositRestriction = res.depositRestriction;
      recordAndNotifyTxChanges(state.bootstrap.transactions, silent);
      renderRestrictionBanners(state.bootstrap.depositRestriction);
      renderCashierTransactions();
      const stamp = tr("lastUpdated", { time: formatSlt(res.refreshedAt, true) });
      document.getElementById("txLastUpdated").textContent = stamp;
      document.getElementById("homeLastUpdated").textContent = stamp;
      if (!silent) {
        haptic("notify", "success");
        showToast(tr("txRefreshed"), "ok");
      }
    } catch (err) {
      const msg = friendlyApiError(err, "loadErrorTx");
      if (!silent) {
        haptic("notify", "error");
        showToast(msg, "err");
      }
      renderErrorCard("txErrorBox", msg, () => refreshTransactions(false));
    } finally {
      state.txLoading = false;
      btn.disabled = false;
      btn.setAttribute("aria-busy", "false");
    }
  }

  function renderSafetyUI(safety) {
    if (!safety) return;
    const swAge = document.getElementById("swAge");
    const swTx = document.getElementById("swTx");
    const swSup = document.getElementById("swSup");
    const swSports = document.getElementById("swSports");
    const swPromo = document.getElementById("swPromo");

    const setSwitch = (node, on, disabled) => {
      node.classList.toggle("on", Boolean(on));
      node.setAttribute("aria-checked", on ? "true" : "false");
      node.disabled = Boolean(disabled);
    };

    setSwitch(swAge, safety.ageConfirmed, safety.ageConfirmed || !initData);
    setSwitch(swTx, safety.notifyTransactions, !initData);
    setSwitch(swSup, safety.notifySupport, !initData);
    setSwitch(swSports, safety.notifySports, !initData);
    setSwitch(swPromo, safety.promoOptIn && !safety.selfExcluded, safety.selfExcluded || !initData);

    document.getElementById("ageDesc").textContent = safety.ageConfirmed
      ? tr("ageConfirmedDesc", { date: formatSlt(safety.ageConfirmedAt) || "18+" })
      : tr("ageDesc");

    document.getElementById("promoDesc").textContent = safety.selfExcluded
      ? tr("promoBlockedBySelfEx")
      : tr("promoNotifDesc");

    const ageBadge = document.getElementById("ageStatusBadge");
    ageBadge.classList.remove("is-hidden");
    ageBadge.classList.toggle("verified", Boolean(safety.ageConfirmed));
    ageBadge.textContent = safety.ageConfirmed ? ("🛡️ " + tr("ageVerifiedBadge")) : ("⚠️ " + tr("agePendingBadge"));

    const limitVal = document.getElementById("depositLimitValue");
    const personalBadge = document.getElementById("personalLimitBadge");
    if (safety.depositLimitLkr) {
      limitVal.textContent = formatLkr(safety.depositLimitLkr);
      personalBadge.textContent = tr("personalLimitNote", { amount: Number(safety.depositLimitLkr).toLocaleString("en-US") });
      personalBadge.classList.remove("is-hidden");
    } else {
      limitVal.textContent = tr("depositLimitUnset");
      personalBadge.classList.add("is-hidden");
    }

    const selfExBtn = document.getElementById("selfExcludeBtn");
    const cool24 = document.getElementById("cool24Btn");
    const cool7d = document.getElementById("cool7dBtn");
    selfExBtn.disabled = Boolean(safety.selfExcluded) || !initData;
    selfExBtn.textContent = safety.selfExcluded ? tr("selfExcludedActiveBtn") : tr("selfExcludeBtn");
    cool24.disabled = Boolean(safety.selfExcluded) || !initData;
    cool7d.disabled = Boolean(safety.selfExcluded) || !initData;
    document.getElementById("setDepositLimitBtn").disabled = !initData;
  }

  function renderTicketsList(tickets) {
    const list = tickets || [];
    const openTickets = list.filter((tk) => tk.status !== "CLOSED").length;
    document.getElementById("statTickets").textContent = String(openTickets);
    const tkBox = document.getElementById("profileTicketsList");
    if (!list.length) {
      tkBox.replaceChildren(el("div", { class: "empty", text: tr("noTickets") }));
      return;
    }
    tkBox.replaceChildren(...list.map((tk) =>
      el("div", {
        class: "row-item clickable",
        role: "button",
        tabindex: "0",
        onclick: () => { haptic("impact", "light"); openTicketThread(tk.id); },
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTicketThread(tk.id); } },
      }, [
        el("div", { class: "row-main" }, [
          el("div", { class: "row-title", text: "#" + tk.id + " · " + tk.subject }),
          el("div", { class: "row-sub", text: tk.category + " · " + (formatSlt(tk.createdAt) || "—") }),
        ]),
        statusPill(tk.status),
      ])
    ));
  }

  function renderBootstrapUI() {
    const data = state.bootstrap;
    if (!data) return;
    const firstName = (data.user && data.user.firstName) || "Member";
    document.getElementById("welcomeText").textContent = tr("welcomeUser", { name: firstName });
    const initials = firstName.trim().split(/\\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "FX";
    document.getElementById("userAvatar").textContent = initials;
    const metaParts = [tr("memberIdLabel", { id: data.user.id })];
    if (data.user.username) metaParts.push("@" + data.user.username);
    document.getElementById("memberMetaText").textContent = metaParts.join(" · ");

    const limits = data.limits || { min: 1000, max: 500000 };
    document.getElementById("limitsNote").textContent = tr("limitsRangeNote", {
      min: Number(limits.min).toLocaleString("en-US"),
      max: Number(limits.max).toLocaleString("en-US"),
    });

    const channel = (data.bot && data.bot.channelUrl) || FALLBACK_CHANNEL;
    document.getElementById("channelBtnWrap").classList.toggle("is-hidden", !channel);

    const stamp = data.serverTime ? tr("lastUpdated", { time: formatSlt(data.serverTime, true) }) : "";
    document.getElementById("homeLastUpdated").textContent = stamp;
    document.getElementById("txLastUpdated").textContent = stamp;

    renderRestrictionBanners(data.depositRestriction);
    renderCashierTransactions();

    document.getElementById("refTotal").textContent = String((data.referrals && data.referrals.totalReferrals) || 0);
    document.getElementById("refActive").textContent = String((data.referrals && data.referrals.activeReferrals) || 0);

    renderTicketsList(data.tickets);
    renderSafetyUI(data.safety);
  }

  async function loadBootstrap() {
    if (!initData) {
      syncSessionChip();
      renderAuthNotice();
      renderGuestHeader();
      if (FALLBACK_CHANNEL) document.getElementById("channelBtnWrap").classList.remove("is-hidden");
      return;
    }
    try {
      const data = await api("/api/miniapp/bootstrap");
      state.sessionExpired = false;
      state.bootstrap = data;
      renderErrorCard("homeAccountError", null);
      renderErrorCard("txErrorBox", null);
      recordAndNotifyTxChanges(data.transactions || [], true);
      const preferredLang = data.user && data.user.language ? data.user.language : state.lang;
      applyLang(preferredLang);

      // Honor start_param deep-link on first load
      const startParam = data.startParam || (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || "";
      if (startParam === "sports" || startParam === "cashier" || startParam === "profile") {
        switchTab(startParam, false);
      }
    } catch (err) {
      const msg = friendlyApiError(err, "loadErrorAccount");
      renderErrorCard("homeAccountError", msg, () => loadBootstrap());
      renderErrorCard("txErrorBox", msg, () => loadBootstrap());
      document.getElementById("homeRecentList").replaceChildren();
      document.getElementById("cashierTxList").replaceChildren();
      document.getElementById("welcomeText").textContent = tr("guestWelcome");
    }
  }

  function sportLabel(sportKey) {
    const map = {
      all: "filterAll",
      football: "sportFootball",
      cricket: "sportCricket",
      tennis: "sportTennis",
      basketball: "sportBasketball",
      table_tennis: "sportTableTennis",
      esports: "sportEsports",
      mma: "sportMma",
      other: "sportOther",
    };
    return tr(map[sportKey] || "sportOther");
  }

  function resolvePerfWindow(data, winKey) {
    const perf = data && data.performance ? data.performance[winKey] : null;
    if (perf && typeof perf === "object") {
      return {
        winRatePct: Number(perf.pickWinRatePct ?? perf.winRatePct ?? 0),
        roiPct: Number(perf.roiPct ?? 0),
        wonPicks: Number(perf.wonPicks ?? 0),
        lostPicks: Number(perf.lostPicks ?? 0),
        voidPicks: Number(perf.voidPicks ?? 0),
        netUnits: Number(perf.netUnits ?? 0),
        avgOdds: Number(perf.avgOdds ?? 0),
      };
    }
    const sum = (data && data.summary) || {};
    const parsedRoi = Number.parseFloat(String(sum.weeklyRoi || "0").replace(/[^0-9.-]/g, ""));
    return {
      winRatePct: Number(sum.winRate || 0),
      roiPct: Number.isFinite(parsedRoi) ? parsedRoi : 0,
      wonPicks: Number(sum.won || 0),
      lostPicks: Number(sum.lost || 0),
      voidPicks: 0,
      netUnits: 0,
      avgOdds: 0,
    };
  }

  function renderSportsUI() {
    const data = state.sports;
    if (!data) return;

    const d30 = resolvePerfWindow(data, "days30");
    const activePerf = resolvePerfWindow(data, state.perfWindow);

    document.getElementById("statWinRate").textContent = d30.winRatePct.toFixed(1) + "%";
    document.getElementById("statRoi30d").textContent = (d30.roiPct >= 0 ? "+" : "") + d30.roiPct.toFixed(1) + "%";

    document.getElementById("spWinRate").textContent = activePerf.winRatePct.toFixed(1) + "%";
    const roiEl = document.getElementById("spRoi");
    roiEl.textContent = (activePerf.roiPct >= 0 ? "+" : "") + activePerf.roiPct.toFixed(1) + "%";
    roiEl.className = "stat-val " + (activePerf.roiPct >= 0 ? "lime" : "neg");
    document.getElementById("spRecord").textContent = activePerf.wonPicks + " / " + activePerf.lostPicks;
    document.getElementById("spNetUnits").textContent = (activePerf.netUnits >= 0 ? "+" : "") + activePerf.netUnits.toFixed(2) + "u";
    document.getElementById("spAvgOdds").textContent = activePerf.avgOdds > 0 ? activePerf.avgOdds.toFixed(2) : "—";

    const formBox = document.getElementById("spRecentForm");
    const formArr = (data.performance && Array.isArray(data.performance.recentForm)) ? data.performance.recentForm : [];
    if (!formArr.length) {
      formBox.replaceChildren(el("span", { class: "card-sub-meta", text: tr("noRecentForm") }));
    } else {
      formBox.replaceChildren(...formArr.slice(0, 10).map((f) => {
        const cls = f === "W" ? "w" : f === "L" ? "l" : "v";
        return el("span", { class: "form-dot " + cls, text: f });
      }));
    }

    // Sport filter chips
    const tips = Array.isArray(data.tips) ? data.tips : [];
    const presentSports = ["all"];
    for (const tp of tips) {
      const sp = tp.sport || "other";
      if (!presentSports.includes(sp)) presentSports.push(sp);
    }
    if (!presentSports.includes(state.sportFilter)) state.sportFilter = "all";
    const chipsHost = document.getElementById("sportFilterChips");
    chipsHost.replaceChildren(...presentSports.map((sp) =>
      el("button", {
        type: "button",
        role: "tab",
        class: "chip" + (state.sportFilter === sp ? " active" : ""),
        "aria-selected": state.sportFilter === sp ? "true" : "false",
        text: sportLabel(sp),
        onclick: () => {
          state.sportFilter = sp;
          haptic("select");
          renderSportsUI();
        },
      })
    ));

    // Daily Match Picks
    const filteredTips = state.sportFilter === "all" ? tips : tips.filter((tp) => (tp.sport || "other") === state.sportFilter);
    const tipsBox = document.getElementById("sportsTipsList");
    if (!filteredTips.length) {
      tipsBox.replaceChildren(el("div", { class: "empty", text: tr("noActivePicks") }));
    } else {
      tipsBox.replaceChildren(...filteredTips.slice(0, 10).map((tp) => {
        const scorePart = tp.scoreHome != null && tp.scoreAway != null ? (" · " + tp.scoreHome + " – " + tp.scoreAway) : "";
        const whenPart = tp.commenceTime ? formatSlt(tp.commenceTime) : "";
        const marketTag = String(tp.market || "h2h").toLowerCase() === "h2h" ? "1X2" : String(tp.market || "").toUpperCase();
        const tags = [
          el("span", { class: "mini-tag", text: marketTag }),
          el("span", { class: "mini-tag lime", text: tp.selection + (tp.odds ? (" @ " + Number(tp.odds).toFixed(2)) : "") }),
        ];
        return el("div", { class: "row-item" }, [
          el("div", { class: "row-main" }, [
            el("div", { class: "row-title", text: tp.homeTeam + " vs " + tp.awayTeam }),
            el("div", { class: "row-sub", text: (tp.sportTitle || "Sports") + (whenPart ? (" · " + whenPart) : "") + scorePart }),
            el("div", { class: "row-tags" }, tags),
          ]),
          statusPill(tp.result || "PENDING"),
        ]);
      }));
    }

    // Best Odds Comparison
    const oddsBox = document.getElementById("sportsOddsList");
    const bestOdds = Array.isArray(data.bestOdds) ? data.bestOdds : [];
    if (!bestOdds.length) {
      oddsBox.replaceChildren(el("div", { class: "empty", text: tr("noBestOdds") }));
    } else {
      oddsBox.replaceChildren(...bestOdds.slice(0, 5).map((o) => {
        const badgeNode = (o.bestValueScore != null && o.bestValueScore > 0.005)
          ? el("span", { class: "pill pill-ok", text: tr("evEdgeLabel", { edge: (o.bestValueScore * 100).toFixed(1) }) })
          : el("span", { class: "pill pill-info", text: tr("oddsBooksCount", { count: Array.isArray(o.bookmakers) ? o.bookmakers.length : 0 }) });
        const cells = [
          el("div", { class: "odds-cell" }, [
            el("div", { class: "odds-cell-lbl", text: "1" }),
            el("div", { class: "odds-cell-val", text: o.bestHomeOdds != null ? Number(o.bestHomeOdds).toFixed(2) : "—" }),
            el("div", { class: "odds-cell-book", text: o.bestHomeBookmaker || "—" }),
          ]),
          el("div", { class: "odds-cell" }, [
            el("div", { class: "odds-cell-lbl", text: "X" }),
            el("div", { class: "odds-cell-val", text: o.bestDrawOdds != null ? Number(o.bestDrawOdds).toFixed(2) : "—" }),
            el("div", { class: "odds-cell-book", text: o.bestDrawBookmaker || "—" }),
          ]),
          el("div", { class: "odds-cell" }, [
            el("div", { class: "odds-cell-lbl", text: "2" }),
            el("div", { class: "odds-cell-val", text: o.bestAwayOdds != null ? Number(o.bestAwayOdds).toFixed(2) : "—" }),
            el("div", { class: "odds-cell-book", text: o.bestAwayBookmaker || "—" }),
          ]),
        ];
        return el("div", { class: "row-item" }, [
          el("div", { class: "row-main" }, [
            el("div", { class: "modal-head" }, [
              el("div", { class: "row-title", text: o.homeTeam + " vs " + o.awayTeam }),
              badgeNode,
            ]),
            el("div", {
              class: "row-sub",
              text: (o.sportTitle || "Sports") + (o.bestSelection ? (" · " + tr("bestSelectionLabel", { selection: o.bestSelection })) : ""),
            }),
            el("div", { class: "odds-strip" }, cells),
          ]),
        ]);
      }));
    }

    // Live Match Centre (accurate scoreHome / scoreAway / isLive / completed / statusText mapping)
    const liveBox = document.getElementById("sportsLiveList");
    const scores = Array.isArray(data.liveScores) ? data.liveScores : [];
    if (!scores.length) {
      liveBox.replaceChildren(el("div", { class: "empty", text: tr("noLiveMatches") }));
    } else {
      liveBox.replaceChildren(...scores.slice(0, 8).map((sc) => {
        const hasScore = sc.scoreHome != null && sc.scoreAway != null;
        const scoreLabel = hasScore ? (sc.scoreHome + " – " + sc.scoreAway) : tr("scorePending");
        const statusKey = sc.isLive ? "LIVE" : (sc.completed ? "FULL TIME" : (sc.statusText || "UPCOMING"));
        return el("div", { class: "row-item" }, [
          el("div", { class: "row-main" }, [
            el("div", { class: "row-title", text: sc.homeTeam + " vs " + sc.awayTeam }),
            el("div", { class: "row-sub", text: (sc.sportTitle || "Sports") + (sc.commenceTime ? (" · " + formatSlt(sc.commenceTime)) : "") }),
          ]),
          el("div", { class: "row-tags" }, [
            el("span", { class: "score-badge", text: scoreLabel }),
            statusPill(statusKey),
          ]),
        ]);
      }));
    }
  }

  async function loadSports(manual) {
    if (state.sportsLoading) return;
    state.sportsLoading = true;
    const btn = document.getElementById("refreshSportsBtn");
    btn.disabled = true;
    try {
      const data = initData
        ? await api("/api/miniapp/sports")
        : await fetch("/api/tips/preview?limit=12").then((r) => {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.json();
          });
      state.sports = data;
      renderErrorCard("sportsErrorBox", null);
      renderSportsUI();
      if (manual) {
        haptic("notify", "success");
        showToast(tr("savedToast"), "ok");
      }
    } catch (err) {
      const msg = friendlyApiError(err, "loadErrorSports");
      renderErrorCard("sportsErrorBox", msg, () => loadSports(true));
      if (!state.sports) {
        document.getElementById("sportsTipsList").replaceChildren();
        document.getElementById("sportsOddsList").replaceChildren(el("div", { class: "empty", text: tr("noBestOdds") }));
        document.getElementById("sportsLiveList").replaceChildren(el("div", { class: "empty", text: tr("noLiveMatches") }));
      }
    } finally {
      state.sportsLoading = false;
      btn.disabled = false;
    }
  }

  async function refreshTickets(manual) {
    if (!initData) return;
    const btn = document.getElementById("refreshTicketsBtn");
    btn.disabled = true;
    try {
      const res = await api("/api/miniapp/tickets");
      if (state.bootstrap) state.bootstrap.tickets = res.tickets || [];
      renderTicketsList(res.tickets || []);
      if (manual) {
        haptic("notify", "success");
        showToast(tr("savedToast"), "ok");
      }
    } catch (err) {
      showToast(friendlyApiError(err, "loadErrorAccount"), "err");
    } finally {
      btn.disabled = false;
    }
  }

  async function openTicketThread(ticketId) {
    try {
      const data = await api("/api/miniapp/tickets/" + ticketId);
      const msgs = (data.messages || []).map((m) =>
        el("div", { class: "msg-bubble" + (m.senderRole === "ADMIN" ? " admin" : "") }, [
          el("div", {
            class: "msg-meta",
            text: (m.senderRole === "ADMIN" ? tr("ticketSupportRole") : tr("ticketUserRole")) + " · " + formatSlt(m.createdAt),
          }),
          el("div", { text: m.message }),
        ])
      );
      const input = el("textarea", { class: "field", rows: "3", placeholder: tr("ticketReplyPlaceholder") });
      const sendBtn = el("button", {
        type: "button",
        class: "btn btn-primary",
        text: tr("ticketSendReply"),
        onclick: async () => {
          const text = input.value.trim();
          if (text.length < 2) return showToast(tr("ticketReplyTooShort"), "err");
          sendBtn.disabled = true;
          try {
            await api("/api/miniapp/tickets/" + ticketId + "/reply", {
              method: "POST",
              body: JSON.stringify({ message: text }),
            });
            haptic("notify", "success");
            showToast(tr("ticketReplySent"), "ok");
            await openTicketThread(ticketId);
            refreshTickets(false);
          } catch (err) {
            haptic("notify", "error");
            showToast(friendlyApiError(err, "loadErrorAccount"), "err");
            sendBtn.disabled = false;
          }
        },
      });
      const content = el("div", null, [
        el("div", { class: "modal-head" }, [
          el("div", { class: "modal-title", text: "#" + data.ticket.id + " · " + data.ticket.subject }),
          statusPill(data.ticket.status),
        ]),
        el("div", { class: "msg-list" }, msgs.length ? msgs : [el("div", { class: "empty", text: tr("ticketNoMessages") })]),
        input,
        el("div", { class: "btn-grid" }, [
          sendBtn,
          el("button", { type: "button", class: "btn btn-secondary", text: tr("closeBtn"), onclick: closeModal }),
        ]),
      ]);
      openModal(content);
    } catch (err) {
      showToast(friendlyApiError(err, "loadErrorAccount"), "err");
    }
  }

  function openNewTicketModal(prefill) {
    const cat = el("select", { class: "field", "aria-label": tr("ticketModalTitle") }, [
      el("option", { value: "DEPOSIT", text: tr("ticketCatDeposit") }),
      el("option", { value: "WITHDRAWAL", text: tr("ticketCatWithdrawal") }),
      el("option", { value: "ACCOUNT", text: tr("ticketCatAccount") }),
      el("option", { value: "SAFETY", text: tr("ticketCatSafety") }),
      el("option", { value: "GENERAL", text: tr("ticketCatGeneral") }),
    ]);
    if (prefill && prefill.category) cat.value = prefill.category;
    const subj = el("input", {
      class: "field",
      type: "text",
      autocomplete: "off",
      placeholder: tr("ticketSubjectPlaceholder"),
      value: (prefill && prefill.subject) || "",
    });
    const msg = el("textarea", {
      class: "field",
      rows: "4",
      placeholder: tr("ticketMessagePlaceholder"),
    });
    const submitBtn = el("button", {
      type: "button",
      class: "btn btn-primary",
      text: tr("ticketSubmitBtn"),
      onclick: async () => {
        if (subj.value.trim().length < 3 || msg.value.trim().length < 3) {
          haptic("notify", "warning");
          return showToast(tr("ticketValidationErr"), "err");
        }
        submitBtn.disabled = true;
        try {
          const res = await api("/api/miniapp/tickets", {
            method: "POST",
            body: JSON.stringify({ category: cat.value, subject: subj.value.trim(), message: msg.value.trim() }),
          });
          haptic("notify", "success");
          showToast(tr("ticketCreatedToast", { id: res.ticketId }), "ok");
          closeModal();
          await refreshTickets(false);
        } catch (err) {
          haptic("notify", "error");
          showToast(friendlyApiError(err, "loadErrorAccount"), "err");
          submitBtn.disabled = false;
        }
      },
    });
    openModal(el("div", null, [
      el("div", { class: "modal-title note-mb", text: tr("ticketModalTitle") }),
      cat,
      subj,
      msg,
      el("div", { class: "btn-grid" }, [
        submitBtn,
        el("button", { type: "button", class: "btn btn-secondary", text: tr("ticketCancelBtn"), onclick: closeModal }),
      ]),
    ]));
  }

  async function updatePrefs(patch, onSuccess) {
    try {
      const res = await api("/api/miniapp/preferences", { method: "POST", body: JSON.stringify(patch) });
      if (state.bootstrap) {
        state.bootstrap.safety = res.safety;
        state.bootstrap.depositRestriction = res.depositRestriction;
      }
      renderSafetyUI(res.safety);
      renderRestrictionBanners(res.depositRestriction);
      haptic("notify", "success");
      showToast(tr("savedToast"), "ok");
      if (typeof onSuccess === "function") onSuccess(res);
      return true;
    } catch (err) {
      haptic("notify", "error");
      showToast(friendlyApiError(err, "loadErrorAccount"), "err");
      return false;
    }
  }

  function openAgeConfirmModal(afterConfirm) {
    const chk = el("input", { type: "checkbox", id: "ageConfirmChk" });
    const confirmBtn = el("button", {
      type: "button",
      class: "btn btn-lime",
      text: tr("confirmAgeAction"),
      onclick: async () => {
        if (!chk.checked) {
          haptic("notify", "warning");
          return showToast(tr("confirmRequiredCheckToast"), "err");
        }
        confirmBtn.disabled = true;
        const ok = await updatePrefs({ ageConfirmed: true, termsAccepted: true });
        if (ok) {
          closeModal();
          if (typeof afterConfirm === "function") afterConfirm();
        } else {
          confirmBtn.disabled = false;
        }
      },
    });
    openModal(el("div", null, [
      el("div", { class: "modal-title", text: tr("confirmAgeTitle") }),
      el("div", { class: "modal-body", text: tr("confirmAgeBody") }),
      el("label", { class: "check-row" }, [chk, el("span", { text: tr("confirmAgeCheck") })]),
      el("div", { class: "btn-grid" }, [
        confirmBtn,
        el("button", { type: "button", class: "btn btn-secondary", text: tr("ticketCancelBtn"), onclick: closeModal }),
      ]),
    ]));
  }

  function openCoolingOffModal(hours) {
    const label = hours === 168 ? tr("cool7dBtn") : tr("cool24Btn");
    const confirmBtn = el("button", {
      type: "button",
      class: "btn btn-primary",
      text: tr("confirmCoolAction"),
      onclick: async () => {
        confirmBtn.disabled = true;
        const ok = await updatePrefs({ coolingOffHours: hours });
        if (ok) closeModal();
        else confirmBtn.disabled = false;
      },
    });
    openModal(el("div", null, [
      el("div", { class: "modal-title", text: tr("confirmCoolTitle") + " (" + label + ")" }),
      el("div", { class: "modal-body", text: tr("confirmCoolBody") }),
      el("div", { class: "btn-grid" }, [
        confirmBtn,
        el("button", { type: "button", class: "btn btn-secondary", text: tr("ticketCancelBtn"), onclick: closeModal }),
      ]),
    ]));
  }

  function openSelfExcludeModal() {
    const chk = el("input", { type: "checkbox", id: "selfExChk" });
    const confirmBtn = el("button", {
      type: "button",
      class: "btn btn-danger",
      text: tr("confirmSelfExAction"),
      onclick: async () => {
        if (!chk.checked) {
          haptic("notify", "warning");
          return showToast(tr("confirmRequiredCheckToast"), "err");
        }
        confirmBtn.disabled = true;
        const ok = await updatePrefs({ selfExcluded: true });
        if (ok) closeModal();
        else confirmBtn.disabled = false;
      },
    });
    openModal(el("div", null, [
      el("div", { class: "modal-title", text: tr("confirmSelfExTitle") }),
      el("div", { class: "modal-body", text: tr("confirmSelfExBody") }),
      el("label", { class: "check-row" }, [chk, el("span", { text: tr("confirmSelfExCheck") })]),
      el("div", { class: "btn-grid" }, [
        confirmBtn,
        el("button", { type: "button", class: "btn btn-secondary", text: tr("ticketCancelBtn"), onclick: closeModal }),
      ]),
    ]));
  }

  function openDepositLimitModal() {
    const limits = (state.bootstrap && state.bootstrap.limits) || { min: 1000, max: 500000 };
    const current = state.bootstrap && state.bootstrap.safety ? state.bootstrap.safety.depositLimitLkr : null;
    const input = el("input", {
      class: "field",
      type: "number",
      inputmode: "numeric",
      min: String(limits.min),
      max: String(limits.max),
      placeholder: tr("depositLimitPlaceholder"),
      value: current ? String(current) : "",
    });
    const presetRow = el("div", { class: "preset-grid" }, [5000, 10000, 25000].map((amt) =>
      el("button", {
        type: "button",
        class: "preset-btn",
        text: "LKR " + amt.toLocaleString("en-US"),
        onclick: () => { input.value = String(amt); haptic("select"); },
      })
    ));
    const saveBtn = el("button", {
      type: "button",
      class: "btn btn-primary",
      text: tr("depositLimitSave"),
      onclick: async () => {
        const val = Number.parseInt(input.value, 10);
        if (!Number.isFinite(val) || val < limits.min || val > limits.max) {
          haptic("notify", "warning");
          return showToast(tr("depositLimitInvalid", {
            min: Number(limits.min).toLocaleString("en-US"),
            max: Number(limits.max).toLocaleString("en-US"),
          }), "err");
        }
        saveBtn.disabled = true;
        const ok = await updatePrefs({ depositLimitLkr: val });
        if (ok) closeModal();
        else saveBtn.disabled = false;
      },
    });
    const clearBtn = el("button", {
      type: "button",
      class: "btn btn-secondary",
      text: tr("depositLimitClear"),
      disabled: !current,
      onclick: async () => {
        clearBtn.disabled = true;
        const ok = await updatePrefs({ depositLimitLkr: null });
        if (ok) closeModal();
        else clearBtn.disabled = false;
      },
    });
    openModal(el("div", null, [
      el("div", { class: "modal-title", text: tr("depositLimitModalTitle") }),
      el("div", {
        class: "modal-body",
        text: tr("limitsRangeNote", {
          min: Number(limits.min).toLocaleString("en-US"),
          max: Number(limits.max).toLocaleString("en-US"),
        }),
      }),
      presetRow,
      input,
      el("div", { class: "btn-stack" }, [
        el("div", { class: "btn-grid" }, [saveBtn, clearBtn]),
        el("button", { type: "button", class: "btn btn-secondary", text: tr("ticketCancelBtn"), onclick: closeModal }),
      ]),
    ]));
  }

  // Navigation & Global Events
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });
  document.getElementById("viewAllTxBtn").addEventListener("click", () => switchTab("cashier"));

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const l = btn.getAttribute("data-lang");
      haptic("select");
      applyLang(l);
      if (initData) updatePrefs({ language: l });
    });
  });

  document.getElementById("globalRefreshBtn").addEventListener("click", async () => {
    const btn = document.getElementById("globalRefreshBtn");
    btn.disabled = true;
    btn.classList.add("spin");
    haptic("impact", "light");
    try {
      await Promise.allSettled([
        initData ? (state.bootstrap ? refreshTransactions(false) : loadBootstrap()) : Promise.resolve(),
        loadSports(false),
      ]);
    } finally {
      btn.classList.remove("spin");
      btn.disabled = false;
    }
  });

  document.querySelectorAll("[data-perf-window]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.perfWindow = btn.getAttribute("data-perf-window") || "days30";
      document.querySelectorAll("[data-perf-window]").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      haptic("select");
      renderSportsUI();
    });
  });

  document.querySelectorAll("[data-tx-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.txFilter = btn.getAttribute("data-tx-filter") || "ALL";
      haptic("select");
      renderCashierTransactions();
    });
  });

  document.getElementById("refreshTxBtn").addEventListener("click", () => refreshTransactions(false));
  document.getElementById("refreshSportsBtn").addEventListener("click", () => loadSports(true));
  document.getElementById("refreshTicketsBtn").addEventListener("click", () => refreshTickets(true));

  document.getElementById("quickDepositBtn").addEventListener("click", () => handleDepositAction("dep"));
  document.getElementById("quickWithdrawBtn").addEventListener("click", () => openBotDeepLink("wd"));
  document.getElementById("cashierDepBtn").addEventListener("click", () => handleDepositAction("dep"));
  document.getElementById("cashierWdBtn").addEventListener("click", () => openBotDeepLink("wd"));
  document.querySelectorAll("[data-preset-lkr]").forEach((btn) => {
    btn.addEventListener("click", () => handleDepositAction("dep_" + btn.getAttribute("data-preset-lkr")));
  });
  document.getElementById("openChannelBtn").addEventListener("click", () => {
    const channel = (state.bootstrap && state.bootstrap.bot && state.bootstrap.bot.channelUrl) || FALLBACK_CHANNEL;
    openExternalTelegramUrl(channel);
  });

  document.getElementById("openNewTicketBtn").addEventListener("click", () => {
    if (!initData) return showToast(tr("openFromTelegramHint"), "err");
    openNewTicketModal();
  });

  document.getElementById("copyRefBtn").addEventListener("click", async () => {
    const link = state.bootstrap && state.bootstrap.referrals && state.bootstrap.referrals.referralLink;
    if (!link) return showToast(tr("refLinkUnavailable"), "err");
    try {
      await navigator.clipboard.writeText(link);
      haptic("notify", "success");
      showToast(tr("refLinkCopied"), "ok");
    } catch (_) {
      showToast(link);
    }
  });

  document.getElementById("shareRefBtn").addEventListener("click", () => {
    const link = state.bootstrap && state.bootstrap.referrals && state.bootstrap.referrals.referralLink;
    if (!link) return showToast(tr("refLinkUnavailable"), "err");
    const shareUrl = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(tr("shareRefText"));
    openExternalTelegramUrl(shareUrl);
  });

  document.getElementById("ageStatusBadge").addEventListener("click", () => {
    if (!initData || (state.bootstrap && state.bootstrap.safety && state.bootstrap.safety.ageConfirmed)) return;
    openAgeConfirmModal();
  });

  document.getElementById("swAge").addEventListener("click", () => {
    if (!initData || (state.bootstrap && state.bootstrap.safety && state.bootstrap.safety.ageConfirmed)) return;
    openAgeConfirmModal();
  });
  document.getElementById("swTx").addEventListener("click", () => {
    if (!initData || !state.bootstrap) return;
    updatePrefs({ notifyTransactions: !state.bootstrap.safety.notifyTransactions });
  });
  document.getElementById("swSup").addEventListener("click", () => {
    if (!initData || !state.bootstrap) return;
    updatePrefs({ notifySupport: !state.bootstrap.safety.notifySupport });
  });
  document.getElementById("swSports").addEventListener("click", () => {
    if (!initData || !state.bootstrap) return;
    updatePrefs({ notifySports: !state.bootstrap.safety.notifySports });
  });
  document.getElementById("swPromo").addEventListener("click", () => {
    if (!initData || !state.bootstrap) return;
    if (state.bootstrap.safety.selfExcluded) return showToast(tr("promoBlockedBySelfEx"), "err");
    updatePrefs({ promoOptIn: !state.bootstrap.safety.promoOptIn });
  });
  document.getElementById("setDepositLimitBtn").addEventListener("click", () => {
    if (!initData) return showToast(tr("openFromTelegramHint"), "err");
    openDepositLimitModal();
  });
  document.getElementById("cool24Btn").addEventListener("click", () => {
    if (!initData) return showToast(tr("openFromTelegramHint"), "err");
    openCoolingOffModal(24);
  });
  document.getElementById("cool7dBtn").addEventListener("click", () => {
    if (!initData) return showToast(tr("openFromTelegramHint"), "err");
    openCoolingOffModal(168);
  });
  document.getElementById("selfExcludeBtn").addEventListener("click", () => {
    if (!initData) return showToast(tr("openFromTelegramHint"), "err");
    openSelfExcludeModal();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && initData && !state.sessionExpired && state.bootstrap) {
      const hasPending = (state.bootstrap.transactions || []).some((t) => t.status === "PENDING");
      if (hasPending) refreshTransactions(true);
    }
  });

  // Initial language & tab from URL / saved preference
  let initialLang = "si";
  try {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get("lang");
    const savedLang = localStorage.getItem("fxc_miniapp_lang");
    const tgLang = tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code;
    if (urlLang && I18N[urlLang]) initialLang = urlLang;
    else if (savedLang && I18N[savedLang]) initialLang = savedLang;
    else if (tgLang && I18N[tgLang]) initialLang = tgLang;
    const urlTab = params.get("tab");
    if (urlTab && ["home", "sports", "cashier", "profile"].includes(urlTab)) {
      switchTab(urlTab, false);
    }
  } catch (_) {}

  applyLang(initialLang);
  syncTelegramBackButton();
  Promise.allSettled([loadBootstrap(), loadSports(false)]);
})();
</script>
</body>
</html>`;
}
