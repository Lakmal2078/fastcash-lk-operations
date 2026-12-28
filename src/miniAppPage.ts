/**
 * Self-contained mobile-first HTML renderer for the FAST X CASH Telegram Mini App (`/miniapp`).
 * Uses strict nonce-based CSP, Telegram WebApp JS SDK, and XSS-safe DOM updates.
 */
import type { Env } from "./types";
import brandIdentity from "./brandIdentity.json";

export function renderMiniAppPage(env: Env, nonce: string): string {
  const botUsername = (env.BOT_USERNAME || "").trim().replace(/^@/, "");
  const channelUrl = (env.CHANNEL_URL || "").trim();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>FAST X CASH — Mini App</title>
<script src="https://telegram.org/js/telegram-web-app.js" nonce="${nonce}"></script>
<style nonce="${nonce}">
:root {
  --bg: ${brandIdentity.colors.background};
  --surface: ${brandIdentity.colors.surface};
  --surface-2: ${brandIdentity.colors.surfaceAlt};
  --border: rgba(167, 182, 202, 0.16);
  --text: #FFFFFF;
  --muted: #A7B6CA;
  --accent: ${brandIdentity.colors.blue};
  --green: #16A34A;
  --red: #DC2626;
  --amber: #EAB308;
  --radius: 14px;
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body {
  margin: 0; padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Sinhala", "Noto Sans Tamil", sans-serif;
  font-size: 14px;
  line-height: 1.45;
  min-height: 100vh;
}
.app { max-width: 520px; margin: 0 auto; padding: 14px 14px 86px; }
.header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 14px; background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); margin-bottom: 14px;
}
.brand { display: flex; align-items: center; gap: 10px; }
.brand-icon {
  width: 36px; height: 36px; border-radius: 10px;
  object-fit: contain; flex-shrink: 0;
}
.brand-title { font-weight: 800; font-size: 15px; letter-spacing: 0.4px; }
.brand-title span { color: ${brandIdentity.colors.lime}; }
.brand-sub { font-size: 11px; color: var(--accent); letter-spacing: 0.8px; text-transform: uppercase; }
.lang-pills { display: flex; gap: 4px; }
.lang-btn {
  background: transparent; color: var(--muted); border: 1px solid var(--border);
  border-radius: 8px; padding: 4px 8px; font-size: 11px; font-weight: 700; cursor: pointer;
}
.lang-btn.active { background: var(--accent); color: #101D2C; border-color: var(--accent); }
.card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 14px; margin-bottom: 12px;
}
.card-title {
  font-size: 11px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase;
  color: var(--muted); margin: 0 0 10px;
}
.stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.stat-box {
  background: var(--surface-2); border-radius: 10px; padding: 10px 8px; text-align: center;
}
.stat-val { font-size: 18px; font-weight: 800; color: var(--text); }
.stat-val.pos { color: var(--green); }
.stat-val.neg { color: var(--red); }
.stat-val.accent { color: var(--accent); }
.stat-lbl { font-size: 11px; color: var(--muted); margin-top: 2px; }
.list { display: flex; flex-direction: column; gap: 8px; }
.row-item {
  background: var(--surface-2); border-radius: 10px; padding: 11px 12px;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  border: 1px solid transparent; cursor: pointer;
}
.row-item:active { border-color: var(--accent); }
.row-main { min-width: 0; flex: 1; }
.row-title { font-weight: 700; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
.pill {
  font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 999px;
  white-space: nowrap;
}
.pill-pending { background: rgba(234, 179, 8, 0.16); color: var(--amber); }
.pill-ok { background: rgba(22, 163, 74, 0.18); color: #4ADE80; }
.pill-err { background: rgba(220, 38, 38, 0.18); color: #F87171; }
.pill-info { background: rgba(94, 234, 212, 0.15); color: var(--accent); }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: none; border-radius: 10px; padding: 11px 14px; font-size: 13px;
  font-weight: 700; cursor: pointer; width: 100%;
}
.btn-primary { background: var(--accent); color: #101D2C; }
.btn-secondary { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }
.btn-danger { background: rgba(220, 38, 38, 0.18); color: #FCA5A5; border: 1px solid rgba(220, 38, 38, 0.4); }
.btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.toggle-row {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 0; border-bottom: 1px solid var(--border);
}
.toggle-row:last-child { border-bottom: none; padding-bottom: 0; }
.toggle-info { padding-right: 12px; }
.toggle-title { font-weight: 600; font-size: 13px; }
.toggle-desc { font-size: 11px; color: var(--muted); }
.switch {
  width: 44px; height: 24px; border-radius: 999px; border: none; cursor: pointer;
  background: #334155; position: relative; flex-shrink: 0; transition: background 0.15s;
}
.switch.on { background: var(--green); }
.switch::after {
  content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px;
  border-radius: 50%; background: #fff; transition: transform 0.15s;
}
.switch.on::after { transform: translateX(20px); }
.field { width: 100%; background: var(--surface-2); color: var(--text); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; font-size: 13px; margin-bottom: 8px; font-family: inherit; }
.tab-panel { display: none; }
.tab-panel.active { display: block; }
.nav {
  position: fixed; bottom: 0; left: 0; right: 0;
  background: rgba(16, 29, 44, 0.96); backdrop-filter: blur(10px);
  border-top: 1px solid var(--border);
  display: flex; justify-content: space-around;
  padding: 8px 6px calc(8px + env(safe-area-inset-bottom, 0px));
  z-index: 50;
}
.nav-btn {
  background: none; border: none; color: var(--muted); font-size: 11px; font-weight: 600;
  display: flex; flex-direction: column; align-items: center; gap: 3px; cursor: pointer; padding: 4px 10px;
}
.nav-btn .ico { font-size: 18px; }
.nav-btn.active { color: var(--accent); }
.banner {
  background: rgba(234, 179, 8, 0.12); border: 1px solid rgba(234, 179, 8, 0.35);
  color: #FDE68A; border-radius: 10px; padding: 10px 12px; font-size: 12px; margin-bottom: 12px;
}
.empty { text-align: center; color: var(--muted); padding: 18px 8px; font-size: 13px; }
.modal-backdrop {
  position: fixed; inset: 0; background: rgba(0,0,0,0.65); z-index: 100;
  display: none; align-items: flex-end; justify-content: center;
}
.modal-backdrop.open { display: flex; }
.modal-sheet {
  width: 100%; max-width: 520px; max-height: 82vh; overflow-y: auto;
  background: var(--surface); border-top-left-radius: 18px; border-top-right-radius: 18px;
  border-top: 1px solid var(--border); padding: 16px;
}
.timeline { border-left: 2px solid var(--border); margin: 10px 0 14px 8px; padding-left: 14px; }
.tl-step { position: relative; margin-bottom: 12px; }
.tl-dot {
  position: absolute; left: -21px; top: 3px; width: 12px; height: 12px;
  border-radius: 50%; background: var(--muted);
}
.tl-dot.done { background: var(--green); }
.tl-dot.pending { background: var(--amber); }
.tl-dot.err { background: var(--red); }
.msg-bubble {
  background: var(--surface-2); border-radius: 10px; padding: 9px 11px; margin-bottom: 8px;
}
.msg-bubble.admin { border-left: 3px solid var(--accent); }
.msg-meta { font-size: 11px; color: var(--muted); margin-bottom: 3px; }
.toast {
  position: fixed; top: 14px; left: 50%; transform: translateX(-50%);
  background: #0F172A; color: #fff; border: 1px solid var(--accent);
  padding: 8px 14px; border-radius: 999px; font-size: 12px; font-weight: 600;
  z-index: 200; display: none;
}
.toast.show { display: block; }
</style>
</head>
<body>
<div class="toast" id="toast"></div>
<div class="app">
  <header class="header">
    <div class="brand">
      <img class="brand-icon" src="/favicon-64.png" alt="" width="36" height="36">
      <div>
        <div class="brand-title">FAST <span>X</span> CASH</div>
        <div class="brand-sub" id="brandSub">MINI APP</div>
      </div>
    </div>
    <div class="lang-pills">
      <button class="lang-btn" data-lang="si">SI</button>
      <button class="lang-btn" data-lang="en">EN</button>
      <button class="lang-btn" data-lang="ta">TA</button>
    </div>
  </header>

  <div id="authNotice" class="banner" style="display:none"></div>

  <!-- TAB 1: HOME -->
  <section class="tab-panel active" id="tab-home">
    <div class="card">
      <div class="card-title" data-i18n="accountOverview">ACCOUNT OVERVIEW</div>
      <div style="font-size:17px;font-weight:800;margin-bottom:10px" id="welcomeText">Loading...</div>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val accent" id="statPending">—</div><div class="stat-lbl" data-i18n="pendingReq">Pending</div></div>
        <div class="stat-box"><div class="stat-val" id="statTickets">—</div><div class="stat-lbl" data-i18n="openTickets">Tickets</div></div>
        <div class="stat-box"><div class="stat-val pos" id="statWinRate">—</div><div class="stat-lbl" data-i18n="winRate30d">30D Win</div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-title" data-i18n="recentActivity">RECENT ACTIVITY</div>
      <div class="list" id="homeRecentList"><div class="empty">Loading...</div></div>
    </div>
    <div class="btn-grid">
      <button class="btn btn-primary" id="quickDepositBtn" data-i18n="depositBtn">💳 Deposit</button>
      <button class="btn btn-secondary" id="quickWithdrawBtn" data-i18n="withdrawBtn">💸 Withdraw</button>
    </div>
  </section>

  <!-- TAB 2: SPORTS -->
  <section class="tab-panel" id="tab-sports">
    <div class="card">
      <div class="card-title" data-i18n="sportsPerf">30-DAY SPORTS PERFORMANCE</div>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val pos" id="spWinRate">—</div><div class="stat-lbl">Win Rate</div></div>
        <div class="stat-box"><div class="stat-val accent" id="spRoi">—</div><div class="stat-lbl">Sim. ROI</div></div>
        <div class="stat-box"><div class="stat-val" id="spRecord">—</div><div class="stat-lbl">W / L</div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-title" data-i18n="todayPicks">DAILY MATCH PICKS</div>
      <div class="list" id="sportsTipsList"><div class="empty">Loading...</div></div>
    </div>
    <div class="card">
      <div class="card-title" data-i18n="liveScores">LIVE MATCH CENTRE</div>
      <div class="list" id="sportsLiveList"><div class="empty">Loading...</div></div>
    </div>
  </section>

  <!-- TAB 3: CASHIER -->
  <section class="tab-panel" id="tab-cashier">
    <div id="restrictionBanner" class="banner" style="display:none"></div>
    <div class="card">
      <div class="card-title" data-i18n="cashierActions">CASHIER CENTRE</div>
      <div class="btn-grid" style="margin-bottom:8px">
        <button class="btn btn-primary" id="cashierDepBtn" data-i18n="depositBtn">💳 Deposit</button>
        <button class="btn btn-secondary" id="cashierWdBtn" data-i18n="withdrawBtn">💸 Withdraw</button>
      </div>
      <div class="row-sub" id="limitsNote" style="text-align:center"></div>
    </div>
    <div class="card">
      <div class="card-title" data-i18n="txHistory">TRANSACTION TRACKER</div>
      <div class="list" id="cashierTxList"><div class="empty">Loading...</div></div>
    </div>
  </section>

  <!-- TAB 4: PROFILE -->
  <section class="tab-panel" id="tab-profile">
    <div class="card">
      <div class="card-title" data-i18n="refSummary">REFERRAL SUMMARY</div>
      <div class="stats-grid" style="grid-template-columns:1fr 1fr;margin-bottom:10px">
        <div class="stat-box"><div class="stat-val accent" id="refTotal">0</div><div class="stat-lbl" data-i18n="totalRefs">Total Referrals</div></div>
        <div class="stat-box"><div class="stat-val pos" id="refActive">0</div><div class="stat-lbl" data-i18n="activeRefs">Active</div></div>
      </div>
      <button class="btn btn-secondary" id="copyRefBtn" data-i18n="copyRefLink">📋 Copy Personal Referral Link</button>
      <div class="row-sub" style="margin-top:8px" data-i18n="refPrivacy">Other users' personal details and financial activity are never disclosed.</div>
    </div>

    <div class="card">
      <div class="card-title" data-i18n="supportTickets">SUPPORT CENTRE</div>
      <div class="list" id="profileTicketsList" style="margin-bottom:10px"><div class="empty">Loading...</div></div>
      <button class="btn btn-primary" id="openNewTicketBtn" data-i18n="newTicketBtn">➕ New Support Ticket</button>
    </div>

    <div class="card">
      <div class="card-title" data-i18n="notifSafety">NOTIFICATIONS &amp; SAFETY</div>
      <div class="toggle-row">
        <div class="toggle-info"><div class="toggle-title" data-i18n="ageTitle">18+ Age Confirmation</div><div class="toggle-desc" id="ageDesc">Required for sports &amp; cashier services</div></div>
        <button class="switch" id="swAge" aria-label="18+ confirmation"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info"><div class="toggle-title" data-i18n="txNotif">Transaction Updates</div><div class="toggle-desc">Deposit &amp; withdrawal approvals</div></div>
        <button class="switch" id="swTx" aria-label="Transaction notifications"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info"><div class="toggle-title" data-i18n="supNotif">Support Replies</div><div class="toggle-desc">Responses to your tickets</div></div>
        <button class="switch" id="swSup" aria-label="Support notifications"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info"><div class="toggle-title" data-i18n="sportNotif">Sports Updates</div><div class="toggle-desc">Optional tips &amp; results alerts</div></div>
        <button class="switch" id="swSports" aria-label="Sports notifications"></button>
      </div>
      <div class="toggle-row">
        <div class="toggle-info"><div class="toggle-title" data-i18n="promoNotif">Promotional Messages</div><div class="toggle-desc">Optional marketing (Off by default)</div></div>
        <button class="switch" id="swPromo" aria-label="Promotional notifications"></button>
      </div>
      <div class="btn-grid" style="margin-top:12px">
        <button class="btn btn-secondary" id="cool24Btn">⏸ 24h Break</button>
        <button class="btn btn-danger" id="selfExcludeBtn">🛑 Self-Exclude</button>
      </div>
    </div>
  </section>
</div>

<!-- Bottom Navigation -->
<nav class="nav">
  <button class="nav-btn active" data-tab="home"><span class="ico">🏠</span><span data-i18n="navHome">Home</span></button>
  <button class="nav-btn" data-tab="sports"><span class="ico">⚽</span><span data-i18n="navSports">Sports</span></button>
  <button class="nav-btn" data-tab="cashier"><span class="ico">💳</span><span data-i18n="navCashier">Cashier</span></button>
  <button class="nav-btn" data-tab="profile"><span class="ico">👤</span><span data-i18n="navProfile">Profile</span></button>
</nav>

<!-- Reusable Bottom Sheet Modal -->
<div class="modal-backdrop" id="modalBackdrop">
  <div class="modal-sheet" id="modalSheet"></div>
</div>

<script nonce="${nonce}">
(function() {
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    try { tg.ready(); tg.expand(); } catch (_) {}
  }

  const FALLBACK_BOT = ${JSON.stringify(botUsername)};
  const FALLBACK_CHANNEL = ${JSON.stringify(channelUrl)};
  const initData = tg && tg.initData ? tg.initData : "";

  const I18N = {
    si: {
      accountOverview: "ගිණුම් සාරාංශය",
      pendingReq: "පොරොත්තු",
      openTickets: "ටිකට්",
      winRate30d: "දින 30 ජය",
      recentActivity: "මෑත ක්‍රියාකාරකම්",
      depositBtn: "💳 තැන්පතු",
      withdrawBtn: "💸 මුදල් ගැනීම",
      sportsPerf: "දින 30 ක්‍රීඩා ප්‍රතිඵල",
      todayPicks: "අද තරඟ තේරීම්",
      liveScores: "සජීවී තරඟ ලකුණු",
      cashierActions: "CASHIER CENTRE",
      txHistory: "ගනුදෙනු තත්ත්වය",
      refSummary: "REFERRAL සාරාංශය",
      totalRefs: "මුළු Referrals",
      activeRefs: "සක්‍රීය",
      copyRefLink: "📋 මගේ Referral Link එක පිටපත් කරන්න",
      refPrivacy: "වෙනත් පරිශීලකයන්ගේ පුද්ගලික හෝ මුදල් තොරතුරු හෙළි නොකෙරේ.",
      supportTickets: "සහාය මධ්‍යස්ථානය",
      newTicketBtn: "➕ නව Support Ticket එකක්",
      notifSafety: "දැනුම්දීම් සහ ආරක්ෂාව",
      ageTitle: "18+ වයස තහවුරු කිරීම",
      txNotif: "ගනුදෙනු දැනුම්දීම්",
      supNotif: "Support පිළිතුරු",
      sportNotif: "ක්‍රීඩා දැනුම්දීම්",
      promoNotif: "ප්‍රවර්ධන පණිවිඩ",
      navHome: "මුල් පිටුව",
      navSports: "ක්‍රීඩා",
      navCashier: "Cashier",
      navProfile: "ගිණුම",
    },
    en: {
      accountOverview: "ACCOUNT OVERVIEW",
      pendingReq: "Pending",
      openTickets: "Tickets",
      winRate30d: "30D Win",
      recentActivity: "RECENT ACTIVITY",
      depositBtn: "💳 Deposit",
      withdrawBtn: "💸 Withdraw",
      sportsPerf: "30-DAY SPORTS PERFORMANCE",
      todayPicks: "DAILY MATCH PICKS",
      liveScores: "LIVE MATCH CENTRE",
      cashierActions: "CASHIER CENTRE",
      txHistory: "TRANSACTION TRACKER",
      refSummary: "REFERRAL SUMMARY",
      totalRefs: "Total Referrals",
      activeRefs: "Active",
      copyRefLink: "📋 Copy Personal Referral Link",
      refPrivacy: "Other users' personal details and financial activity are never disclosed.",
      supportTickets: "SUPPORT CENTRE",
      newTicketBtn: "➕ New Support Ticket",
      notifSafety: "NOTIFICATIONS & SAFETY",
      ageTitle: "18+ Age Confirmation",
      txNotif: "Transaction Updates",
      supNotif: "Support Replies",
      sportNotif: "Sports Updates",
      promoNotif: "Promotional Messages",
      navHome: "Home",
      navSports: "Sports",
      navCashier: "Cashier",
      navProfile: "Profile",
    },
    ta: {
      accountOverview: "கணக்கு சுருக்கம்",
      pendingReq: "நிலுவை",
      openTickets: "டிக்கெட்",
      winRate30d: "30நாள் வெற்றி",
      recentActivity: "சமீபத்திய செயல்பாடு",
      depositBtn: "💳 வைப்பு",
      withdrawBtn: "💸 எடுப்பு",
      sportsPerf: "30-நாள் விளையாட்டு செயல்திறன்",
      todayPicks: "இன்றைய தேர்வுகள்",
      liveScores: "நேரடி போட்டி முடிவுகள்",
      cashierActions: "CASHIER CENTRE",
      txHistory: "பரிவர்த்தனை நிலை",
      refSummary: "REFERRAL சுருக்கம்",
      totalRefs: "மொத்த Referrals",
      activeRefs: "செயலில்",
      copyRefLink: "📋 Referral இணைப்பை நகலெடுக்கவும்",
      refPrivacy: "மற்ற பயனர்களின் தனிப்பட்ட அல்லது நிதி விவரங்கள் பகிரப்படாது.",
      supportTickets: "ஆதரவு மையம்",
      newTicketBtn: "➕ புதிய ஆதரவு டிக்கெட்",
      notifSafety: "அறிவிப்பு & பாதுகாப்பு",
      ageTitle: "18+ வயது உறுதிப்படுத்தல்",
      txNotif: "பரிவர்த்தனை அறிவிப்புகள்",
      supNotif: "ஆதரவு பதில்கள்",
      sportNotif: "விளையாட்டு அறிவிப்புகள்",
      promoNotif: "விளம்பர செய்திகள்",
      navHome: "முகப்பு",
      navSports: "விளையாட்டு",
      navCashier: "Cashier",
      navProfile: "சுயவிவரம்",
    }
  };

  let state = {
    lang: "si",
    bootstrap: null,
    sports: null,
  };

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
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

  function showToast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 2600);
  }

  function applyLang(lang) {
    state.lang = I18N[lang] ? lang : "si";
    const dict = I18N[state.lang];
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (key && dict[key]) node.textContent = dict[key];
    });
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === state.lang);
    });
  }

  async function api(path, opts) {
    const headers = Object.assign({ "X-Telegram-Init-Data": initData }, (opts && opts.headers) || {});
    if (opts && opts.body) headers["Content-Type"] = "application/json";
    const res = await fetch(path, Object.assign({}, opts, { headers }));
    const data = await res.json().catch(() => ({ ok: false, error: "Invalid server response" }));
    if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
    return data;
  }

  function statusPill(status) {
    const s = String(status || "PENDING").toUpperCase();
    const cls = s === "APPROVED" || s === "WON" || s === "CLOSED" ? "pill-ok"
      : s === "REJECTED" || s === "LOST" ? "pill-err"
      : s === "ANSWERED" ? "pill-info" : "pill-pending";
    return el("span", { class: "pill " + cls, text: s });
  }

  function openModal(contentNode) {
    const sheet = document.getElementById("modalSheet");
    sheet.replaceChildren(contentNode);
    document.getElementById("modalBackdrop").classList.add("open");
  }

  function closeModal() {
    document.getElementById("modalBackdrop").classList.remove("open");
  }

  document.getElementById("modalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  });

  function openTxTimeline(tx) {
    const status = String(tx.status || "PENDING").toUpperCase();
    const tl = el("div", { class: "timeline" }, [
      el("div", { class: "tl-step" }, [
        el("div", { class: "tl-dot done" }),
        el("div", { class: "row-title", text: "Request Submitted" }),
        el("div", { class: "row-sub", text: tx.createdAt || "Recorded" }),
      ]),
      ...(tx.kind === "DEPOSIT" && tx.hasReceipt ? [el("div", { class: "tl-step" }, [
        el("div", { class: "tl-dot done" }),
        el("div", { class: "row-title", text: "Receipt Received" }),
        el("div", { class: "row-sub", text: "Verified in system" }),
      ])] : []),
      el("div", { class: "tl-step" }, [
        el("div", { class: "tl-dot " + (status === "APPROVED" ? "done" : status === "REJECTED" ? "err" : "pending") }),
        el("div", { class: "row-title", text: status === "PENDING" ? "Pending Admin Verification" : "Final Decision: " + status }),
        el("div", { class: "row-sub", text: tx.rejectionReason ? ("Reason: " + tx.rejectionReason) : (tx.updatedAt || "Awaiting admin action") }),
      ]),
    ]);

    const box = el("div", null, [
      el("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px" }, [
        el("div", { style: "font-weight:800;font-size:16px", text: tx.kind + " #" + tx.id }),
        statusPill(status),
      ]),
      el("div", { class: "row-sub", text: "LKR " + Number(tx.amount || 0).toLocaleString() + " · " + tx.paymentMethod }),
      tl,
      el("button", { class: "btn btn-secondary", text: "Close", onclick: closeModal }),
    ]);
    openModal(box);
  }

  function renderTxList(containerId, items) {
    const box = document.getElementById(containerId);
    if (!items || !items.length) {
      box.replaceChildren(el("div", { class: "empty", text: "No transactions yet." }));
      return;
    }
    box.replaceChildren(...items.map((tx) =>
      el("div", { class: "row-item", onclick: () => openTxTimeline(tx) }, [
        el("div", { class: "row-main" }, [
          el("div", { class: "row-title", text: (tx.kind === "DEPOSIT" ? "💳 Deposit #" : "💸 Withdrawal #") + tx.id }),
          el("div", { class: "row-sub", text: "LKR " + Number(tx.amount || 0).toLocaleString() + " · " + tx.paymentMethod }),
        ]),
        statusPill(tx.status),
      ])
    ));
  }

  function openBotDeepLink(startParam) {
    const bot = (state.bootstrap && state.bootstrap.bot && state.bootstrap.bot.username) || FALLBACK_BOT;
    if (!bot) {
      showToast("Open the bot chat to continue.");
      return;
    }
    const url = "https://t.me/" + bot + (startParam ? ("?start=" + encodeURIComponent(startParam)) : "");
    if (tg && typeof tg.openTelegramLink === "function") {
      tg.openTelegramLink(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  async function openTicketThread(ticketId) {
    try {
      const data = await api("/api/miniapp/tickets/" + ticketId);
      const msgs = (data.messages || []).map((m) =>
        el("div", { class: "msg-bubble" + (m.senderRole === "ADMIN" ? " admin" : "") }, [
          el("div", { class: "msg-meta", text: (m.senderRole === "ADMIN" ? "Support Team" : "You") + " · " + (m.createdAt || "") }),
          el("div", { text: m.message }),
        ])
      );
      const input = el("textarea", { class: "field", rows: "3", placeholder: "Write your reply..." });
      const sendBtn = el("button", {
        class: "btn btn-primary",
        text: "Send Reply",
        onclick: async () => {
          const text = input.value.trim();
          if (text.length < 2) return showToast("Please enter a reply.");
          sendBtn.disabled = true;
          try {
            await api("/api/miniapp/tickets/" + ticketId + "/reply", {
              method: "POST",
              body: JSON.stringify({ message: text }),
            });
            showToast("Reply sent");
            await openTicketThread(ticketId);
          } catch (err) {
            showToast(err.message);
            sendBtn.disabled = false;
          }
        },
      });
      const content = el("div", null, [
        el("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px" }, [
          el("div", { style: "font-weight:800;font-size:15px", text: "Ticket #" + data.ticket.id + " · " + data.ticket.subject }),
          statusPill(data.ticket.status),
        ]),
        el("div", { style: "margin:10px 0" }, msgs.length ? msgs : [el("div", { class: "empty", text: "No messages yet." })]),
        input,
        el("div", { class: "btn-grid" }, [
          sendBtn,
          el("button", { class: "btn btn-secondary", text: "Close", onclick: closeModal }),
        ]),
      ]);
      openModal(content);
    } catch (err) {
      showToast(err.message);
    }
  }

  function openNewTicketModal() {
    const cat = el("select", { class: "field" }, [
      el("option", { value: "DEPOSIT", text: "Deposit Support" }),
      el("option", { value: "WITHDRAWAL", text: "Withdrawal Support" }),
      el("option", { value: "ACCOUNT", text: "Account & Safety" }),
      el("option", { value: "GENERAL", text: "General Inquiry" }),
    ]);
    const subj = el("input", { class: "field", type: "text", placeholder: "Subject (e.g. Deposit #10482)" });
    const msg = el("textarea", { class: "field", rows: "4", placeholder: "Describe your issue..." });
    const submitBtn = el("button", {
      class: "btn btn-primary",
      text: "Submit Ticket",
      onclick: async () => {
        if (subj.value.trim().length < 3 || msg.value.trim().length < 3) {
          return showToast("Enter subject & message (min 3 chars).");
        }
        submitBtn.disabled = true;
        try {
          const res = await api("/api/miniapp/tickets", {
            method: "POST",
            body: JSON.stringify({ category: cat.value, subject: subj.value.trim(), message: msg.value.trim() }),
          });
          showToast("Ticket #" + res.ticketId + " created");
          closeModal();
          await loadBootstrap();
        } catch (err) {
          showToast(err.message);
          submitBtn.disabled = false;
        }
      },
    });
    openModal(el("div", null, [
      el("div", { style: "font-weight:800;font-size:16px;margin-bottom:10px", text: "New Support Ticket" }),
      cat, subj, msg,
      el("div", { class: "btn-grid" }, [
        submitBtn,
        el("button", { class: "btn btn-secondary", text: "Cancel", onclick: closeModal }),
      ]),
    ]));
  }

  function syncSafetySwitches(safety) {
    if (!safety) return;
    document.getElementById("swAge").classList.toggle("on", !!safety.ageConfirmed);
    document.getElementById("swTx").classList.toggle("on", !!safety.notifyTransactions);
    document.getElementById("swSup").classList.toggle("on", !!safety.notifySupport);
    document.getElementById("swSports").classList.toggle("on", !!safety.notifySports);
    document.getElementById("swPromo").classList.toggle("on", !!safety.promoOptIn);
  }

  async function updatePrefs(patch) {
    try {
      const res = await api("/api/miniapp/preferences", { method: "POST", body: JSON.stringify(patch) });
      if (state.bootstrap) {
        state.bootstrap.safety = res.safety;
        state.bootstrap.depositRestriction = res.depositRestriction;
      }
      syncSafetySwitches(res.safety);
      renderRestrictionBanner(res.depositRestriction);
      showToast("Saved");
    } catch (err) {
      showToast(err.message);
    }
  }

  function renderRestrictionBanner(restriction) {
    const b = document.getElementById("restrictionBanner");
    if (restriction && restriction.restricted) {
      b.style.display = "block";
      b.textContent = restriction.reason === "self_excluded"
        ? "🛑 Self-exclusion is active. Deposits & promotions are blocked; withdrawals and support remain available."
        : "⏸ Cooling-off break is active until " + (restriction.until || "") + ". Deposits are temporarily paused.";
    } else {
      b.style.display = "none";
    }
  }

  async function loadBootstrap() {
    if (!initData) {
      const notice = document.getElementById("authNotice");
      notice.style.display = "block";
      notice.textContent = "Open this Mini App from the FAST X CASH Telegram Bot to view your personal account, transactions, and support tickets.";
      document.getElementById("welcomeText").textContent = "FAST X CASH · Guest Preview";
      renderTxList("homeRecentList", []);
      renderTxList("cashierTxList", []);
      return;
    }
    const data = await api("/api/miniapp/bootstrap");
    state.bootstrap = data;
    applyLang(data.user.language || "si");
    document.getElementById("welcomeText").textContent = "Welcome, " + (data.user.firstName || "Member");
    const pendingCount = (data.transactions || []).filter((tx) => tx.status === "PENDING").length;
    const openTickets = (data.tickets || []).filter((tk) => tk.status !== "CLOSED").length;
    document.getElementById("statPending").textContent = String(pendingCount);
    document.getElementById("statTickets").textContent = String(openTickets);
    document.getElementById("limitsNote").textContent =
      "Limits: LKR " + Number(data.limits.min).toLocaleString() + " – LKR " + Number(data.limits.max).toLocaleString();

    renderRestrictionBanner(data.depositRestriction);
    renderTxList("homeRecentList", (data.transactions || []).slice(0, 4));
    renderTxList("cashierTxList", data.transactions || []);

    document.getElementById("refTotal").textContent = String(data.referrals.totalReferrals || 0);
    document.getElementById("refActive").textContent = String(data.referrals.activeReferrals || 0);

    const tkBox = document.getElementById("profileTicketsList");
    if (!data.tickets || !data.tickets.length) {
      tkBox.replaceChildren(el("div", { class: "empty", text: "No support tickets yet." }));
    } else {
      tkBox.replaceChildren(...data.tickets.map((tk) =>
        el("div", { class: "row-item", onclick: () => openTicketThread(tk.id) }, [
          el("div", { class: "row-main" }, [
            el("div", { class: "row-title", text: "#" + tk.id + " · " + tk.subject }),
            el("div", { class: "row-sub", text: tk.category + " · " + (tk.createdAt || "") }),
          ]),
          statusPill(tk.status),
        ])
      ));
    }
    syncSafetySwitches(data.safety);
  }

  async function loadSports() {
    try {
      const data = initData
        ? await api("/api/miniapp/sports")
        : await fetch("/api/tips/preview?limit=10").then((r) => r.json());
      state.sports = data;
      const perf30 = data.performance && data.performance.days30 ? data.performance.days30 : null;
      const wr = perf30 ? perf30.winRate : (data.summary ? data.summary.winRate : 0);
      const roi = perf30 ? perf30.roi : (data.summary ? data.summary.weeklyRoi : "0.0%");
      const rec = perf30 ? (perf30.won + "/" + perf30.lost) : ((data.summary ? data.summary.won : 0) + "/" + (data.summary ? data.summary.lost : 0));

      document.getElementById("statWinRate").textContent = Number(wr || 0).toFixed(1) + "%";
      document.getElementById("spWinRate").textContent = Number(wr || 0).toFixed(1) + "%";
      document.getElementById("spRoi").textContent = typeof roi === "number" ? (roi >= 0 ? "+" : "") + roi.toFixed(1) + "%" : String(roi || "—");
      document.getElementById("spRecord").textContent = rec;

      const tipsBox = document.getElementById("sportsTipsList");
      const tips = data.tips || [];
      if (!tips.length) {
        tipsBox.replaceChildren(el("div", { class: "empty", text: "No active picks right now." }));
      } else {
        tipsBox.replaceChildren(...tips.slice(0, 8).map((tp) =>
          el("div", { class: "row-item" }, [
            el("div", { class: "row-main" }, [
              el("div", { class: "row-title", text: tp.homeTeam + " vs " + tp.awayTeam }),
              el("div", { class: "row-sub", text: tp.selection + (tp.odds ? (" @ " + Number(tp.odds).toFixed(2)) : "") + " · " + tp.sportTitle }),
            ]),
            statusPill(tp.result || "PENDING"),
          ])
        ));
      }

      const liveBox = document.getElementById("sportsLiveList");
      const scores = data.liveScores || [];
      if (!scores.length) {
        liveBox.replaceChildren(el("div", { class: "empty", text: "No live matches tracked at the moment." }));
      } else {
        liveBox.replaceChildren(...scores.slice(0, 8).map((sc) =>
          el("div", { class: "row-item" }, [
            el("div", { class: "row-main" }, [
              el("div", { class: "row-title", text: sc.homeTeam + " vs " + sc.awayTeam }),
              el("div", { class: "row-sub", text: (sc.homeScore != null && sc.awayScore != null) ? (sc.homeScore + " : " + sc.awayScore) : "Score pending" }),
            ]),
            statusPill(sc.completed ? "FULL TIME" : "LIVE"),
          ])
        ));
      }
    } catch (_) {
      document.getElementById("sportsTipsList").replaceChildren(el("div", { class: "empty", text: "Sports data temporarily unavailable." }));
    }
  }

  // Event bindings
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + target));
    });
  });

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const l = btn.getAttribute("data-lang");
      applyLang(l);
      if (initData) updatePrefs({ language: l });
    });
  });

  document.getElementById("quickDepositBtn").addEventListener("click", () => openBotDeepLink("dep"));
  document.getElementById("quickWithdrawBtn").addEventListener("click", () => openBotDeepLink("wd"));
  document.getElementById("cashierDepBtn").addEventListener("click", () => openBotDeepLink("dep"));
  document.getElementById("cashierWdBtn").addEventListener("click", () => openBotDeepLink("wd"));
  document.getElementById("openNewTicketBtn").addEventListener("click", () => {
    if (!initData) return showToast("Open from Telegram to create tickets.");
    openNewTicketModal();
  });

  document.getElementById("copyRefBtn").addEventListener("click", async () => {
    const link = state.bootstrap && state.bootstrap.referrals && state.bootstrap.referrals.referralLink;
    if (!link) return showToast("Referral link unavailable.");
    try {
      await navigator.clipboard.writeText(link);
      showToast("Referral link copied!");
    } catch (_) {
      showToast(link);
    }
  });

  document.getElementById("swAge").addEventListener("click", () => {
    if (!initData) return;
    if (state.bootstrap && state.bootstrap.safety && state.bootstrap.safety.ageConfirmed) return;
    updatePrefs({ ageConfirmed: true });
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
    updatePrefs({ promoOptIn: !state.bootstrap.safety.promoOptIn });
  });
  document.getElementById("cool24Btn").addEventListener("click", () => {
    if (!initData) return;
    updatePrefs({ coolingOffHours: 24 });
  });
  document.getElementById("selfExcludeBtn").addEventListener("click", () => {
    if (!initData) return;
    if (window.confirm("Activate self-exclusion? Deposits and promotions will be blocked; withdrawals and support remain available.")) {
      updatePrefs({ selfExcluded: true });
    }
  });

  applyLang("si");
  Promise.allSettled([loadBootstrap(), loadSports()]);
})();
</script>
</body>
</html>`;
}
