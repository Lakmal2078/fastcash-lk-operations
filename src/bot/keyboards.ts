import { InlineKeyboard, type Context } from "grammy";
import { getContactConfig } from "../config";
import { Language, PAYMENT_METHOD_NAMES, t } from "../i18n";
import { normalizeChannelUrl } from "../tips";
import type { Env } from "../types";
import { resolveAdminRole } from "./accessControl";
import { replyOrEdit, type BotRuntime } from "./context";

export function cancelKeyboard(lang: Language = "si") {
  const dict = t(lang);
  return new InlineKeyboard().text(dict.cancelBtn, "cancel_flow");
}

export function quickAmountKeyboard(
  prefix: "dep_amt" | "wd_amt",
  lang: Language = "si",
  min = 1000,
  max = 100000
) {
  const dict = t(lang);
  const presets = [1000, 2000, 5000, 10000, 25000, 50000];
  const validPresets = presets.filter((amt) => amt >= min && amt <= max);

  const kb = new InlineKeyboard();
  let rowCount = 0;
  for (let i = 0; i < validPresets.length; i++) {
    const amt = validPresets[i];
    kb.text(amt.toLocaleString(), `${prefix}:${amt}`);
    rowCount++;
    if (rowCount === 3 && i !== validPresets.length - 1) {
      kb.row();
      rowCount = 0;
    }
  }
  if (validPresets.length > 0) {
    kb.row();
  }
  kb.text(dict.cancelBtn, "cancel_flow");
  return kb;
}

export function languageKeyboard() {
  return new InlineKeyboard()
    .text("🇱🇰 සිංහල (Sinhala)", "lang:si")
    .row()
    .text("🇬🇧 English", "lang:en")
    .row()
    .text("🇮🇳 தமிழ் (Tamil)", "lang:ta")
    .row()
    .text("⬅️ Back / ආපසු", "back");
}

export function paymentMethodKeyboard(prefix: "pay_dep" | "pay_wd", lang: Language = "si") {
  const kb = new InlineKeyboard();
  kb.text(PAYMENT_METHOD_NAMES.BOC[lang], `${prefix}:BOC`).row();
  kb.text(PAYMENT_METHOD_NAMES.PEOPLES[lang], `${prefix}:PEOPLES`).row();
  kb.text(PAYMENT_METHOD_NAMES.SAMPATH[lang], `${prefix}:SAMPATH`).row();
  kb.text(PAYMENT_METHOD_NAMES.LOLC[lang], `${prefix}:LOLC`).row();
  kb.text(PAYMENT_METHOD_NAMES.IPAY[lang], `${prefix}:IPAY`).row();
  kb.text(PAYMENT_METHOD_NAMES.EZCASH[lang], `${prefix}:EZCASH`).row();
  if (prefix === "pay_wd") {
    kb.text(PAYMENT_METHOD_NAMES.BANK[lang], `${prefix}:BANK`).row();
  }
  kb.text(t(lang).cancelBtn, "cancel_flow");
  return kb;
}

export function depositStepKeyboard(lang: Language = "si") {
  const dict = t(lang);
  const changeMethodText =
    lang === "en"
      ? "🔄 Change Payment Method"
      : lang === "ta"
      ? "🔄 கணக்கு முறையை மாற்றவும்"
      : "🔄 වෙනත් ගිණුමක් තෝරන්න";
  return new InlineKeyboard()
    .text(changeMethodText, "deposit")
    .row()
    .text(dict.cancelBtn, "cancel_flow");
}

export function confirmDepositKeyboard(lang: Language = "si") {
  const dict = t(lang);
  const kb = new InlineKeyboard();
  kb.text(PAYMENT_METHOD_NAMES.BOC[lang], "conf_dep:BOC").row();
  kb.text(PAYMENT_METHOD_NAMES.PEOPLES[lang], "conf_dep:PEOPLES").row();
  kb.text(PAYMENT_METHOD_NAMES.SAMPATH[lang], "conf_dep:SAMPATH").row();
  kb.text(PAYMENT_METHOD_NAMES.LOLC[lang], "conf_dep:LOLC").row();
  kb.text(PAYMENT_METHOD_NAMES.IPAY[lang], "conf_dep:IPAY").row();
  kb.text(PAYMENT_METHOD_NAMES.EZCASH[lang], "conf_dep:EZCASH").row();
  kb.text(dict.cancelBtn, "cancel_flow");
  return kb;
}

type ContactConfig = ReturnType<typeof getContactConfig>;

export function appendContactButtons(
  kb: InlineKeyboard,
  lang: Language,
  config: ContactConfig,
  facebook = false,
  preferCommunity = false
): InlineKeyboard {
  const dict = t(lang);
  if (preferCommunity && config.whatsappCommunityUrl) {
    if (kb.inline_keyboard.at(-1)?.length) kb.row();
    kb.url(dict.whatsappCommunityBtn, config.whatsappCommunityUrl);
  } else if (config.whatsappUrl) {
    if (kb.inline_keyboard.at(-1)?.length) kb.row();
    kb.url(dict.faqBtnContactSupport, config.whatsappUrl);
  }
  if (facebook && config.facebookPageUrl) {
    if (kb.inline_keyboard.at(-1)?.length) kb.row();
    kb.url(dict.facebookBtn, config.facebookPageUrl);
  }
  return kb;
}

export function faqMenuKeyboard(lang: Language, env: Env, config: ContactConfig): InlineKeyboard {
  const dict = t(lang);
  const kb = new InlineKeyboard()
    .text(dict.faqBtnRegister, "faq:register")
    .row()
    .text(dict.faqBtnLimits, "faq:limits")
    .row()
    .text(dict.faqBtnDeposit, "faq:deposit")
    .row()
    .text(dict.faqBtnWithdraw, "faq:withdraw")
    .row()
    .text(dict.faqBtnPlayerId, "faq:playerid")
    .row()
    .text(dict.faqBtnProcessingTime, "faq:time");

  appendContactButtons(kb, lang, config, true);
  const officialFaqChannel = normalizeChannelUrl(env.CHANNEL_URL, env.CHANNEL_USERNAME);
  if (officialFaqChannel) {
    kb.row().url(dict.btnOfficialChannel, officialFaqChannel);
  }
  kb.row().text(dict.btnBack, "back");
  return kb;
}

export async function showFaqMenu(runtime: BotRuntime, ctx: Context, lang: Language, isEdit = false): Promise<void> {
  const dict = t(lang);
  const kb = faqMenuKeyboard(lang, runtime.env, runtime.config);
  await replyOrEdit(
    ctx,
    dict.faqMenuHeader,
    { parse_mode: "Markdown", reply_markup: kb, link_preview_options: { is_disabled: true } },
    isEdit
  );
}

export function cashierSubmenuKeyboard(lang: Language): InlineKeyboard {
  const dict = t(lang);
  return new InlineKeyboard()
    .text(dict.btnDeposit, "deposit")
    .text(dict.btnWithdraw, "withdraw")
    .row()
    .text(dict.btnConfirmDeposit, "confirm_deposit")
    .text(lang === "en" ? "🔎 Track Request" : lang === "ta" ? "🔎 கோரிக்கை நிலை" : "🔎 තත්ත්වය බලන්න", "track_tx")
    .row()
    .text(dict.btnHistory, "history")
    .text(lang === "en" ? "📏 Limits" : lang === "ta" ? "📏 வரம்புகள்" : "📏 සීමා (Limits)", "faq:limits")
    .row()
    .text(dict.btnBack, "back");
}

export function sportsSubmenuKeyboard(lang: Language): InlineKeyboard {
  const dict = t(lang);
  return new InlineKeyboard()
    .text(dict.btnFreeTips, "view_free_tips")
    .text("📡 Live Scores", "view_live_scores")
    .row()
    .text("💹 Best Odds", "view_best_odds")
    .text("📈 Win Rate & ROI", "view_tips_performance")
    .row()
    .text(dict.btnRegistration, "xbet")
    .row()
    .text(dict.btnBack, "back");
}

export function accountSubmenuKeyboard(lang: Language): InlineKeyboard {
  const dict = t(lang);
  return new InlineKeyboard()
    .text(dict.btnDashboard, "user_dashboard")
    .text(dict.btnReferral, "referral")
    .row()
    .text(dict.btnMyId, "id_info")
    .text(dict.btnHistory, "history")
    .row()
    .text(dict.btnBack, "back");
}

export function settingsSubmenuKeyboard(lang: Language, env: Env): InlineKeyboard {
  const dict = t(lang);
  const base = (env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");
  const kb = new InlineKeyboard()
    .text(dict.btnLanguage, "choose_lang")
    .row()
    .text(lang === "en" ? "🔔 Notifications & Safety" : lang === "ta" ? "🔔 அறிவிப்பு & பாதுகாப்பு" : "🔔 දැනුම්දීම් සහ ආරක්ෂාව", "safety_menu")
    .row();
  if (base.startsWith("https://") || base.startsWith("http://")) {
    kb.url(lang === "en" ? "🔒 Privacy Policy" : lang === "ta" ? "🔒 தனியுரிமைக் கொள்கை" : "🔒 Privacy Policy", `${base}/privacy`).row();
  } else {
    kb.text("🔒 Privacy Policy", "settings:privacy").row();
  }
  kb.text(lang === "en" ? "📜 Terms & Rules" : lang === "ta" ? "📜 விதிமுறைகள்" : "📜 Terms & Conditions", "settings:terms")
    .row()
    .text(dict.btnBack, "back");
  return kb;
}

export function createMainMenu(env: Env, adminIds: Set<number>, config: ContactConfig) {
  const mainMenuChannelUrl = normalizeChannelUrl(env.CHANNEL_URL, env.CHANNEL_USERNAME) || "";
  const rawBase = (env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");
  const miniAppUrl = rawBase.startsWith("https://") ? `${rawBase}/miniapp` : "";
  return function mainMenu(userId: number, lang: Language) {
    const dict = t(lang);
    const cashierLabel = lang === "en" ? "💳 Cashier Centre" : lang === "ta" ? "💳 பண மையம்" : "💳 Cashier Centre";
    const sportsLabel = lang === "en" ? "📊 Sports Centre" : lang === "ta" ? "📊 விளையாட்டு மையம்" : "📊 Sports Centre";
    const accountLabel = lang === "en" ? "👤 My Account" : lang === "ta" ? "👤 என் கணக்கு" : "👤 මගේ ගිණුම";
    const supportLabel = lang === "en" ? "🎧 Help & Support" : lang === "ta" ? "🎧 உதவி & ஆதரவு" : "🎧 උදව් සහ සහාය";
    const safetyLabel = lang === "en" ? "🛡️ Safety & Privacy" : lang === "ta" ? "🛡️ பாதுகாப்பு" : "🛡️ ආරක්ෂාව";
    const settingsLabel = lang === "en" ? "⚙️ Settings" : lang === "ta" ? "⚙️ அமைப்புகள்" : "⚙️ සැකසුම්";
    const miniAppLabel = lang === "en" ? "📱 Open Mini App" : lang === "ta" ? "📱 Mini App திறக்கவும்" : "📱 Mini App විවෘත කරන්න";

    // Clean category-based Main Menu
    const kb = new InlineKeyboard()
      .text(cashierLabel, "menu_cat:cashier")
      .text(sportsLabel, "menu_cat:sports")
      .row()
      .text(accountLabel, "menu_cat:account")
      .text(supportLabel, "support_menu")
      .row()
      .text(safetyLabel, "safety_menu")
      .text(settingsLabel, "menu_cat:settings");

    if (miniAppUrl) {
      kb.row().webApp(miniAppLabel, miniAppUrl);
    }

    if (mainMenuChannelUrl.startsWith("http")) {
      kb.row().url(dict.btnOfficialChannel, mainMenuChannelUrl);
    }

    appendContactButtons(kb, lang, config, true, true);

    if (resolveAdminRole(env, adminIds, userId) !== null) {
      kb.row().text(dict.btnAdminPanel, "admin_panel");
    }
    return kb;
  };
}
