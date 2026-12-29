import { InlineKeyboard, type Bot } from "grammy";
import * as db from "../db";
import { t, type Language } from "../i18n";
import { escapeHtml } from "../telegram/templates";
import { escapeMarkdown } from "../utils";
import { checkChannelAccess, safeAnswerCallbackQuery } from "./accessControl";
import { BotRuntime, getUserLang, type MyContext } from "./context";
import { languageKeyboard, paymentMethodKeyboard } from "./keyboards";

export async function checkChannelMembership(
  bot: Bot<MyContext>,
  channelUsername: string | undefined,
  userId: number
): Promise<{ isMember: boolean; status: "member" | "non_member" | "unknown" }> {
  return checkChannelAccess(bot, channelUsername, userId);
}

interface OnboardingDraft {
  referredBy: number | null;
  depositPrefillAmount: number | null;
  lang: Language;
  ageConfirmed: boolean;
  termsAccepted: boolean;
  createdAt: number;
}

function parseStartPayload(payload: string): {
  referredBy: number | null;
  depositPrefillAmount: number | null;
  deepLinkAction: "deposit" | "withdraw" | null;
  attrSource: string | null;
  attrCampaign: string | null;
  attrSubId: string | null;
} {
  let referredBy: number | null = null;
  let depositPrefillAmount: number | null = null;
  let deepLinkAction: "deposit" | "withdraw" | null = null;
  let attrSource: string | null = null;
  let attrCampaign: string | null = null;
  let attrSubId: string | null = null;

  if (!payload) return { referredBy, depositPrefillAmount, deepLinkAction, attrSource, attrCampaign, attrSubId };

  if (payload === "dep") {
    deepLinkAction = "deposit";
    attrSource = "miniapp_deposit";
  } else if (payload === "wd") {
    deepLinkAction = "withdraw";
    attrSource = "miniapp_withdraw";
  } else if (payload.startsWith("ref") && /^\d+$/.test(payload.slice(3))) {
    referredBy = parseInt(payload.slice(3), 10);
    attrSource = "referral";
  } else if (payload.startsWith("dep_")) {
    attrSource = "deposit_calculator";
    const parsed = Number.parseInt(payload.slice(4), 10);
    if (Number.isFinite(parsed) && parsed > 0) depositPrefillAmount = parsed;
  } else if (payload.startsWith("c_")) {
    const parts = payload.slice(2).split("_s_");
    attrCampaign = parts[0] || null;
    attrSubId = parts[1] || null;
    attrSource = "campaign";
  } else if (payload.startsWith("landing_")) {
    attrSource = payload.slice(8) || "landing";
  } else if (payload.startsWith("sub_")) {
    attrSubId = payload.slice(4) || null;
    attrSource = "subid";
  } else {
    attrSource = payload;
  }

  return { referredBy, depositPrefillAmount, deepLinkAction, attrSource, attrCampaign, attrSubId };
}

export function registerOnboarding(runtime: BotRuntime) {
  const { bot, env, adminIds, mainMenu } = runtime;

  // ========== /start (Smart Onboarding preserving referral & deep-link payloads) ==========
  bot.command("start", async (ctx) => {
    const user = ctx.from;
    if (!user) return;

    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    const payload = ctx.match ? String(ctx.match).trim() : "";
    const parsed = parseStartPayload(payload);

    if (payload) {
      db.recordAnalyticsEvent(env.DB, {
        eventName: "bot_start",
        telegramPayload: payload,
        userId: user.id,
        source: parsed.attrSource,
        campaign: parsed.attrCampaign,
        subId: parsed.attrSubId,
        language: lang,
      }).catch(() => {});
    }

    // Check whether user is returning (already onboarded) or admin
    let existingUser: any = null;
    let safetyPrefs: any = null;
    try {
      [existingUser, safetyPrefs] = await Promise.all([
        db.getUser(env.DB, user.id),
        db.getSafetyPreferences(env.DB, user.id),
      ]);
    } catch {}

    const isReturning = Boolean(
      adminIds.has(user.id) ||
        Number(safetyPrefs?.onboarding_completed || 0) === 1 ||
        Boolean(existingUser)
    );

    // Direct deposit deep-link (/start dep or /start dep_5000) preserves immediate cashier flow
    if (parsed.depositPrefillAmount !== null || parsed.deepLinkAction === "deposit") {
      try {
        await db.saveUser(env.DB, user.id, user.username || null, user.first_name || null, parsed.referredBy, lang);
        if (parsed.referredBy && parsed.referredBy !== user.id) {
          await db.addReferral(env.DB, parsed.referredBy, user.id);
        }
      } catch {}

      const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id).catch(() => ({ restricted: false }));
      if (restricted.restricted) {
        await db.clearUserState(env.DB, user.id).catch(() => {});
        await ctx.reply(
          "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting. Withdrawals and Support remain fully available.",
          { reply_markup: mainMenu(user.id, lang) }
        );
        return;
      }

      if (parsed.depositPrefillAmount !== null) {
        await db.setUserState(env.DB, user.id, "deposit_prefill", {
          prefillAmount: parsed.depositPrefillAmount,
          createdAt: Date.now(),
        });
      } else {
        await db.clearUserState(env.DB, user.id).catch(() => {});
      }

      const amountLine =
        parsed.depositPrefillAmount !== null
          ? lang === "en"
            ? `💰 Selected amount: *LKR ${parsed.depositPrefillAmount.toLocaleString()}*\n\n`
            : lang === "ta"
            ? `💰 தேர்ந்தெடுக்கப்பட்ட தொகை: *LKR ${parsed.depositPrefillAmount.toLocaleString()}*\n\n`
            : `💰 තෝරාගත් මුදල: *LKR ${parsed.depositPrefillAmount.toLocaleString()}*\n\n`
          : "";
      await ctx.reply(`${amountLine}${dict.selectDepositMethod}`, {
        parse_mode: "Markdown",
        reply_markup: paymentMethodKeyboard("pay_dep", lang),
      });
      return;
    }

    // Direct withdrawal deep-link (/start wd)
    if (parsed.deepLinkAction === "withdraw") {
      try {
        await db.saveUser(env.DB, user.id, user.username || null, user.first_name || null, parsed.referredBy, lang);
        if (parsed.referredBy && parsed.referredBy !== user.id) {
          await db.addReferral(env.DB, parsed.referredBy, user.id);
        }
        await db.clearUserState(env.DB, user.id);
      } catch {}
      await ctx.reply(`STEP 1 OF 5 — METHOD\n\n${dict.selectWithdrawMethod}`, {
        parse_mode: "Markdown",
        reply_markup: paymentMethodKeyboard("pay_wd", lang),
      });
      return;
    }

    // Returning user or admin -> skip onboarding and show concise welcome + Main Menu
    if (isReturning) {
      try {
        await db.saveUser(env.DB, user.id, user.username || null, user.first_name || null, parsed.referredBy, lang);
        if (parsed.referredBy && parsed.referredBy !== user.id) {
          await db.addReferral(env.DB, parsed.referredBy, user.id);
        }
        await db.clearUserState(env.DB, user.id);
      } catch (err) {
        console.warn("[Onboarding] Returning user save skipped:", err);
      }

      const returningGreeting =
        existingUser && !adminIds.has(user.id)
          ? lang === "en"
            ? `👋 Welcome back, *${escapeMarkdown(user.first_name || "Member")}*!\n\n${dict.mainMenuHeader}`
            : lang === "ta"
            ? `👋 மீண்டும் வருக, *${escapeMarkdown(user.first_name || "Member")}*!\n\n${dict.mainMenuHeader}`
            : `👋 නැවත සාදරයෙන් පිළිගනිමු, *${escapeMarkdown(user.first_name || "Member")}*!\n\n${dict.mainMenuHeader}`
          : dict.welcomeBanner(escapeMarkdown(user.first_name || "Member"));

      await ctx.reply(returningGreeting, {
        parse_mode: "Markdown",
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }

    // Brand-new user -> Smart Onboarding preserving referral payload through every step!
    const draft: OnboardingDraft = {
      referredBy: parsed.referredBy,
      depositPrefillAmount: parsed.depositPrefillAmount,
      lang,
      ageConfirmed: false,
      termsAccepted: false,
      createdAt: Date.now(),
    };
    await db.setUserState(env.DB, user.id, "onboarding_lang", draft).catch(() => {});

    const step1Kb = new InlineKeyboard()
      .text("🇱🇰 සිංහල (Sinhala)", "onb:lang:si")
      .row()
      .text("🇬🇧 English", "onb:lang:en")
      .row()
      .text("🇮🇳 தமிழ் (Tamil)", "onb:lang:ta");

    await ctx.reply(
      [
        "👋 <b>Welcome to FAST X CASH</b>",
        "<i>Step 1 of 4 — Select Language</i>",
        "",
        "කරුණාකර ඔබගේ භාෂාව තෝරන්න:",
        "Please select your preferred language:",
        "உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்:",
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: step1Kb }
    );
  });

  // ========== Smart Onboarding Callbacks ==========
  bot.callbackQuery(/^onb:/, async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await safeAnswerCallbackQuery(ctx);

    const data = ctx.callbackQuery.data;
    const state = await db.getUserState(env.DB, user.id).catch(() => null);
    const prev = (state?.data || {}) as Partial<OnboardingDraft>;
    const draft: OnboardingDraft = {
      referredBy: typeof prev.referredBy === "number" ? prev.referredBy : null,
      depositPrefillAmount: typeof prev.depositPrefillAmount === "number" ? prev.depositPrefillAmount : null,
      lang: (prev.lang === "en" || prev.lang === "ta" || prev.lang === "si" ? prev.lang : "si") as Language,
      ageConfirmed: Boolean(prev.ageConfirmed),
      termsAccepted: Boolean(prev.termsAccepted),
      createdAt: typeof prev.createdAt === "number" ? prev.createdAt : Date.now(),
    };

    if (data.startsWith("onb:lang:")) {
      const chosen = data.split(":")[2] as Language;
      if (chosen === "si" || chosen === "en" || chosen === "ta") {
        draft.lang = chosen;
      }
      await db.setUserState(env.DB, user.id, "onboarding_age", draft).catch(() => {});

      const ageText =
        draft.lang === "en"
          ? "🔞 <b>Step 2 of 4 — Age Confirmation (18+)</b>\n\nFAST X CASH services are strictly for adults aged <b>18 and above</b>.\nPlease confirm your age to continue:"
          : draft.lang === "ta"
          ? "🔞 <b>படி 2 / 4 — வயது உறுதிப்படுத்தல் (18+)</b>\n\nFAST X CASH சேவைகள் <b>18 வயது மற்றும் அதற்கு மேற்பட்டவர்களுக்கு</b> மட்டுமே.\nதொடர உறுதிப்படுத்தவும்:"
          : "🔞 <b>පියවර 2 / 4 — වයස තහවුරු කිරීම (18+)</b>\n\nFAST X CASH සේවාවන් <b>වයස අවුරුදු 18 හෝ ඊට වැඩි</b> පුද්ගලයින් සඳහා පමණි.\nඉදිරියට යාමට තහවුරු කරන්න:";

      const kb = new InlineKeyboard()
        .text(draft.lang === "en" ? "✅ I confirm I am 18+" : draft.lang === "ta" ? "✅ எனக்கு 18+ வயது" : "✅ මම 18+ බව තහවුරු කරමි", "onb:age:yes")
        .row()
        .text(draft.lang === "en" ? "❌ Under 18 (Exit)" : draft.lang === "ta" ? "❌ 18 கீழ் (வெளியேறு)" : "❌ 18 ට අඩුයි", "onb:age:no");

      await ctx.editMessageText(ageText, { parse_mode: "HTML", reply_markup: kb }).catch(() =>
        ctx.reply(ageText, { parse_mode: "HTML", reply_markup: kb })
      );
      return;
    }

    if (data === "onb:age:no") {
      await db.clearUserState(env.DB, user.id).catch(() => {});
      const stopMsg =
        draft.lang === "en"
          ? "🚫 Access restricted. FAST X CASH services are only available to individuals aged 18+."
          : draft.lang === "ta"
          ? "🚫 அணுகல் தடைசெய்யப்பட்டுள்ளது. 18+ வயதுடையவர்களுக்கு மட்டுமே அனுமதி."
          : "🚫 ප්‍රවේශය සීමා කර ඇත. මෙම සේවාව වයස 18+ පුද්ගලයින් සඳහා පමණි.";
      await ctx.editMessageText(stopMsg).catch(() => ctx.reply(stopMsg));
      return;
    }

    if (data === "onb:age:yes") {
      draft.ageConfirmed = true;
      await db.setUserState(env.DB, user.id, "onboarding_terms", draft).catch(() => {});

      const termsText =
        draft.lang === "en"
          ? "📜 <b>Step 3 of 4 — Privacy &amp; Responsible Gaming</b>\n\n• We protect your personal data and never share your activity with third parties.\n• Promotional broadcasts are <b>OFF by default</b> (manage anytime in Safety &amp; Privacy).\n• Sports insights do not guarantee outcomes. Please play responsibly."
          : draft.lang === "ta"
          ? "📜 <b>படி 3 / 4 — தனியுரிமை &amp; பொறுப்பான பயன்பாடு</b>\n\n• உங்கள் தனிப்பட்ட தரவு பாதுகாக்கப்படும்.\n• விளம்பர செய்திகள் இயல்பாக <b>OFF</b> நிலையில் இருக்கும்.\n• விளையாட்டு குறிப்புகள் வெற்றியை உறுதிப்படுத்தாது."
          : "📜 <b>පියවර 3 / 4 — පෞද්ගලිකත්වය සහ වගකීම් සහගත භාවිතය</b>\n\n• ඔබගේ පෞද්ගලික දත්ත ආරක්ෂා කෙරෙන අතර තෙවන පාර්ශවයන්ට හෙළි නොකෙරේ.\n• Promotional දැනුම්දීම් <b>default ලෙස OFF</b> කර ඇත.\n• ක්‍රීඩා විශ්ලේෂණ මගින් ප්‍රතිඵල සහතික නොකෙරේ.";

      const kb = new InlineKeyboard()
        .text(draft.lang === "en" ? "✅ Accept & Continue" : draft.lang === "ta" ? "✅ ஏற்றுக்கொண்டு தொடரவும்" : "✅ පිළිගෙන ඉදිරියට යන්න", "onb:terms:yes");

      await ctx.editMessageText(termsText, { parse_mode: "HTML", reply_markup: kb }).catch(() =>
        ctx.reply(termsText, { parse_mode: "HTML", reply_markup: kb })
      );
      return;
    }

    if (data === "onb:terms:yes") {
      draft.termsAccepted = true;
      await db.setUserState(env.DB, user.id, "onboarding_channel", draft).catch(() => {});

      const channelUrl = env.CHANNEL_URL || "https://t.me/fast_xbet_official_tips";
      const chanText =
        draft.lang === "en"
          ? "📢 <b>Step 4 of 4 — Official Sports Intelligence Channel</b>\n\nJoin our official channel for daily match picks, live score updates, and transparent performance reports.\n<i>(Optional — withdrawals, support, and safety controls are always accessible.)</i>"
          : draft.lang === "ta"
          ? "📢 <b>படி 4 / 4 — அதிகாரப்பூர்வ சேனல்</b>\n\nதினசரி குறிப்புகள் மற்றும் நேரடி முடிவுகளுக்கு எங்கள் அதிகாரப்பூர்வ சேனலில் இணையுங்கள்.\n<i>(விருப்பத்திற்குரியது)</i>"
          : "📢 <b>පියවර 4 / 4 — නිල Telegram Channel එක</b>\n\nදිනපතා match picks, live scores සහ performance reports ලබාගැනීමට අපගේ නිල Channel එකට එක්වන්න.\n<i>(අනිවාර්ය නොවේ — Withdrawals, Support සහ Safety සේවාවන් ඕනෑම විටෙක ලබාගත හැක.)</i>";

      const kb = new InlineKeyboard()
        .url("📢 Join Official Channel", channelUrl)
        .row()
        .text(draft.lang === "en" ? "🚀 Finish & Open Main Menu" : draft.lang === "ta" ? "🚀 முதன்மை மெனுவைத் திற" : "🚀 අවසන් කර Main Menu විවෘත කරන්න", "onb:finish");

      await ctx.editMessageText(chanText, { parse_mode: "HTML", reply_markup: kb }).catch(() =>
        ctx.reply(chanText, { parse_mode: "HTML", reply_markup: kb })
      );
      return;
    }

    if (data === "onb:finish") {
      const nowIso = new Date().toISOString();
      try {
        await db.saveUser(env.DB, user.id, user.username || null, user.first_name || null, draft.referredBy, draft.lang);
        await db.setUserLanguage(env.DB, user.id, draft.lang);
        if (draft.referredBy && draft.referredBy !== user.id) {
          await db.addReferral(env.DB, draft.referredBy, user.id);
        }
        await db.upsertSafetyPreferences(env.DB, user.id, {
          ageConfirmed: draft.ageConfirmed,
          ageConfirmedAt: draft.ageConfirmed ? nowIso : null,
          termsAcceptedAt: draft.termsAccepted ? nowIso : null,
          onboardingCompleted: true,
          promotionalMessages: false,
        });
        await db.clearUserState(env.DB, user.id);
      } catch (err) {
        console.warn("[Onboarding] Final save warning:", err);
      }

      const welcome =
        draft.lang === "en"
          ? `✅ <b>Setup Complete!</b>\n\nWelcome to <b>FAST X CASH</b>, ${escapeHtml(user.first_name || "Member")}.\nChoose a category below:`
          : draft.lang === "ta"
          ? `✅ <b>அமைப்பு முடிந்தது!</b>\n\n<b>FAST X CASH</b>-க்கு வரவேற்கிறோம், ${escapeHtml(user.first_name || "Member")}.`
          : `✅ <b>සැකසීම සම්පූර්ණයි!</b>\n\n<b>FAST X CASH</b> වෙත සාදරයෙන් පිළිගනිමු, ${escapeHtml(user.first_name || "Member")}.\nපහත කාණ්ඩයකින් තෝරන්න:`;

      await ctx.editMessageText(welcome, { parse_mode: "HTML", reply_markup: mainMenu(user.id, draft.lang) }).catch(() =>
        ctx.reply(welcome, { parse_mode: "HTML", reply_markup: mainMenu(user.id, draft.lang) })
      );
    }
  });

  // ========== Callback: Check Channel Join (preserves pending referral/onboarding state) ==========
  bot.callbackQuery("check_channel_join", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);

    const check = await checkChannelMembership(bot, env.CHANNEL_USERNAME, user.id);
    if (!check.isMember) {
      await safeAnswerCallbackQuery(ctx, {
        text: dict.notJoinedAlert,
        show_alert: true,
      });
      return;
    }

    await safeAnswerCallbackQuery(ctx);
    try {
      await ctx.deleteMessage();
    } catch {}

    // Preserve any pending referral ID stored before force-join prompt
    const existingState = await db.getUserState(env.DB, user.id).catch(() => null);
    const preservedRef = typeof existingState?.data?.referredBy === "number" ? existingState.data.referredBy : null;
    await db.saveUser(env.DB, user.id, user.username || null, user.first_name || null, preservedRef, lang);
    if (preservedRef && preservedRef !== user.id) {
      await db.addReferral(env.DB, preservedRef, user.id).catch(() => {});
    }
    await db.clearUserState(env.DB, user.id);

    await ctx.reply(dict.welcomeBanner(escapeMarkdown(user.first_name || "Member")), {
      reply_markup: mainMenu(user.id, lang),
    });
  });

  // ========== /cancel command ==========
  bot.command("cancel", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    await db.clearUserState(env.DB, user.id);
    await ctx.reply(dict.cancelled, {
      reply_markup: mainMenu(user.id, lang),
    });
  });

  // ========== /language command ==========
  bot.command(["language", "lang"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    await ctx.reply(dict.chooseLanguage, {
      reply_markup: languageKeyboard(),
    });
  });

  // ========== /menu command ==========
  bot.command("menu", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    await ctx.reply(dict.mainMenuHeader, {
      reply_markup: mainMenu(user.id, lang),
    });
  });
}
