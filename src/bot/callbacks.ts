import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { Language, t } from "../i18n";
import { RateLimiter } from "../rateLimit";
import { escapeCode, escapeMarkdown, getTransactionLimits } from "../utils";
import { safeAnswerCallbackQuery } from "./accessControl";
import { BotRuntime, getUserLang, replyOrEdit } from "./context";
import {
  accountSubmenuKeyboard,
  cancelKeyboard,
  cashierSubmenuKeyboard,
  languageKeyboard,
  settingsSubmenuKeyboard,
  showFaqMenu,
  sportsSubmenuKeyboard,
} from "./keyboards";
import { renderReferralDashboard } from "./referrals";
import { renderSafetyAndNotificationsPanel } from "./safetyPanel";
import {
  buildCancelTicketKeyboard,
  renderSupportHub,
  renderTicketCategoryPicker,
  renderTicketThread,
  renderUserTicketList,
  type TicketCategory,
} from "./supportSystem";
import type { TipsViews } from "./tipsViews";
import { renderTransactionTracker } from "./tracker";
import type { Transactions } from "./transactions";

import { createAdminCallbacks } from "./adminCallbacks";
import { createCashierCallbacks } from "./cashierCallbacks";
import { createTipsCallbacks } from "./tipsCallbacks";

export function registerCallbacks(runtime: BotRuntime, views: TipsViews, transactions: Transactions, rateLimiter: RateLimiter) {
  const { bot, env, adminIds, mainMenu } = runtime;

  const tips = createTipsCallbacks(runtime, views, rateLimiter);
  const cashierButtons = createCashierCallbacks(runtime, transactions);
  const admin = createAdminCallbacks(runtime);

  // ========== Callback queries (single-ack guaranteed via safeAnswerCallbackQuery) ==========
  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const user = ctx.from;
    if (!user) return;

    try {
      let lang = await getUserLang(env.DB, user.id);
      let dict = t(lang);

      // Category-based Main Menu submenus
      if (data === "menu_cat:cashier") {
        const title =
          lang === "en"
            ? "💳 <b>CASHIER CENTRE</b>\n\nChoose an action below:"
            : lang === "ta"
            ? "💳 <b>பண மையம் (CASHIER CENTRE)</b>\n\nகீழே ஒரு விருப்பத்தைத் தேர்ந்தெடுக்கவும்:"
            : "💳 <b>CASHIER CENTRE</b>\n\nඅවශ්‍ය සේවාව පහතින් තෝරන්න:";
        await replyOrEdit(ctx, title, { parse_mode: "HTML", reply_markup: cashierSubmenuKeyboard(lang) }, true);
        return;
      }

      if (data === "menu_cat:sports") {
        const title =
          lang === "en"
            ? "📊 <b>SPORTS CENTRE</b>\n\nView daily match picks, live scores, best odds, and verified ROI:"
            : lang === "ta"
            ? "📊 <b>விளையாட்டு மையம் (SPORTS CENTRE)</b>\n\nகுறிப்புகள், நேரடி முடிவுகள் மற்றும் ROI விவரங்கள்:"
            : "📊 <b>SPORTS CENTRE</b>\n\nදිනපතා tips, live scores, best odds සහ Win Rate / ROI බලන්න:";
        await replyOrEdit(ctx, title, { parse_mode: "HTML", reply_markup: sportsSubmenuKeyboard(lang) }, true);
        return;
      }

      if (data === "menu_cat:account") {
        const title =
          lang === "en"
            ? "👤 <b>MY ACCOUNT</b>\n\nManage your profile, referral summary, and transaction history:"
            : lang === "ta"
            ? "👤 <b>என் கணக்கு (MY ACCOUNT)</b>\n\nசுயவிவரம், பரிந்துரைகள் மற்றும் வரலாறு:"
            : "👤 <b>මගේ ගිණුම (MY ACCOUNT)</b>\n\nඔබගේ dashboard, referral සාරාංශය සහ ඉතිහාසය බලන්න:";
        await replyOrEdit(ctx, title, { parse_mode: "HTML", reply_markup: accountSubmenuKeyboard(lang) }, true);
        return;
      }

      if (data === "menu_cat:settings") {
        const title =
          lang === "en"
            ? "⚙️ <b>SETTINGS</b>\n\nLanguage, privacy policy, and terms:"
            : lang === "ta"
            ? "⚙️ <b>அமைப்புகள் (SETTINGS)</b>\n\nமொழி, தனியுரிமை மற்றும் விதிமுறைகள்:"
            : "⚙️ <b>සැකසුම් (SETTINGS)</b>\n\nභාෂාව, පෞද්ගලිකත්ව ප්‍රතිපත්තිය සහ කොන්දේසි:";
        await replyOrEdit(ctx, title, { parse_mode: "HTML", reply_markup: settingsSubmenuKeyboard(lang, env) }, true);
        return;
      }

      if (data === "settings:privacy") {
        await replyOrEdit(
          ctx,
          "🔒 <b>PRIVACY POLICY — FAST X CASH</b>\n\n• We collect only minimum operational data required to process requests and prevent fraud.\n• Photos are never stored without your explicit confirmation.\n• Referral summaries never disclose third-party identities or deposit amounts.\n• Promotional messages are OFF by default.",
          { parse_mode: "HTML", reply_markup: new InlineKeyboard().text(dict.btnBack, "menu_cat:settings") },
          true
        );
        return;
      }

      if (data === "settings:terms") {
        await replyOrEdit(
          ctx,
          "📜 <b>TERMS &amp; RESPONSIBLE GAMING</b>\n\n• Strictly 18+ only.\n• Sports insights are informational estimates and never guarantee outcomes.\n• Users may enable cooling-off breaks or self-exclusion anytime under Safety &amp; Privacy while retaining access to withdrawals and support.",
          { parse_mode: "HTML", reply_markup: new InlineKeyboard().text(dict.btnBack, "menu_cat:settings") },
          true
        );
        return;
      }

      // Transaction Tracker callbacks
      if (data === "track_tx" || data.startsWith("track_tx:")) {
        const parts = data.split(":");
        let preferredKind: "DEPOSIT" | "WITHDRAWAL" | undefined;
        let idPart: number | null = null;
        if (parts.length >= 3 && (parts[1] === "dep" || parts[1] === "wd")) {
          preferredKind = parts[1] === "dep" ? "DEPOSIT" : "WITHDRAWAL";
          idPart = Number.parseInt(parts[2], 10);
        } else if (parts.length >= 2) {
          idPart = Number.parseInt(parts[1], 10);
        }
        await renderTransactionTracker(
          ctx,
          user.id,
          lang,
          idPart !== null && Number.isSafeInteger(idPart) ? idPart : null,
          true,
          preferredKind
        );
        return;
      }

      // Safety & Notification Preferences callbacks
      if (data === "safety_menu" || data.startsWith("safety:")) {
        if (data === "safety:age_confirm") {
          await db.upsertSafetyPreferences(env.DB, user.id, {
            ageConfirmed: true,
            ageConfirmedAt: new Date().toISOString(),
          });
          await safeAnswerCallbackQuery(ctx, { text: "✅ 18+ age confirmation recorded." });
          await renderSafetyAndNotificationsPanel(ctx, user.id, lang, true);
          return;
        }
        if (data.startsWith("safety:tog:")) {
          const which = data.split(":")[2];
          const prefs = await db.getSafetyPreferences(env.DB, user.id).catch(() => null);
          if (which === "tx") {
            await db.upsertSafetyPreferences(env.DB, user.id, { notifyTransactions: Number(prefs?.notify_transactions ?? 1) !== 1 });
          } else if (which === "sup") {
            await db.upsertSafetyPreferences(env.DB, user.id, { notifySupport: Number(prefs?.notify_support ?? 1) !== 1 });
          } else if (which === "sports") {
            const nextSports = Number(prefs?.notify_sports ?? 0) !== 1;
            if (nextSports && Number(prefs?.self_excluded || 0) === 1) {
              await safeAnswerCallbackQuery(ctx, {
                text: "🚫 Sports notifications remain disabled while self-exclusion is active.",
                show_alert: true,
              });
              return;
            }
            await db.upsertSafetyPreferences(env.DB, user.id, { notifySports: nextSports });
          } else if (which === "promo") {
            const nextPromo = Number(prefs?.promotional_messages ?? 0) !== 1;
            if (nextPromo && Number(prefs?.self_excluded || 0) === 1) {
              await safeAnswerCallbackQuery(ctx, {
                text: "🚫 Promotional notifications remain disabled while self-exclusion is active.",
                show_alert: true,
              });
              return;
            }
            await db.upsertSafetyPreferences(env.DB, user.id, { promotionalMessages: nextPromo });
          }
          await renderSafetyAndNotificationsPanel(ctx, user.id, lang, true);
          return;
        }
        if (data.startsWith("safety:cool:")) {
          const hours = Number.parseInt(data.split(":")[2] || "", 10);
          if (hours !== 24 && hours !== 168) {
            await safeAnswerCallbackQuery(ctx, {
              text: "Invalid cooling-off duration. Choose 24h or 7 days.",
              show_alert: true,
            });
            return;
          }
          const existingPrefs = await db.getSafetyPreferences(env.DB, user.id).catch(() => null);
          const nowMs = Date.now();
          const targetMs = nowMs + hours * 3600_000;
          const existingUntilMs = existingPrefs?.cooling_off_until
            ? Date.parse(String(existingPrefs.cooling_off_until))
            : NaN;
          if (Number.isFinite(existingUntilMs) && existingUntilMs > nowMs && existingUntilMs >= targetMs) {
            await safeAnswerCallbackQuery(ctx, {
              text: "🛡️ Active cooling-off period cannot be shortened.",
              show_alert: true,
            });
            return;
          }
          const untilIso = new Date(targetMs).toISOString();
          await db.upsertSafetyPreferences(env.DB, user.id, { coolingOffUntil: untilIso });
          await safeAnswerCallbackQuery(ctx, { text: `⏸️ Cooling-off break active for ${hours}h.` });
          await renderSafetyAndNotificationsPanel(ctx, user.id, lang, true);
          return;
        }
        if (data === "safety:selfex:ask") {
          const confirmKb = new InlineKeyboard()
            .text("🚫 Confirm Self-Exclusion", "safety:selfex:confirm")
            .row()
            .text("⬅️ Cancel", "safety_menu");
          await replyOrEdit(
            ctx,
            "🚫 <b>CONFIRM SELF-EXCLUSION</b>\n\nActivating self-exclusion will immediately:\n• Block new deposit requests\n• Disable all promotional &amp; sports notifications\n• Keep withdrawals and customer support accessible\n\nAre you sure you want to activate self-exclusion?",
            { parse_mode: "HTML", reply_markup: confirmKb },
            true
          );
          return;
        }
        if (data === "safety:selfex:confirm") {
          await db.upsertSafetyPreferences(env.DB, user.id, {
            selfExcluded: true,
            promotionalMessages: false,
            notifySports: false,
          });
          await safeAnswerCallbackQuery(ctx, { text: "🚫 Self-exclusion activated.", show_alert: true });
          await renderSafetyAndNotificationsPanel(ctx, user.id, lang, true);
          return;
        }
        await renderSafetyAndNotificationsPanel(ctx, user.id, lang, true);
        return;
      }

      // Two-Way Support Ticket callbacks
      if (data === "support_menu") {
        await renderSupportHub(runtime, ctx, lang, true);
        return;
      }
      if (data === "ticket:new") {
        await renderTicketCategoryPicker(ctx, lang, true);
        return;
      }
      if (data.startsWith("ticket:cat:")) {
        const cat = (data.split(":")[2] || "GENERAL") as TicketCategory;
        await db.setUserState(env.DB, user.id, "ticket_subject", { category: cat });
        await replyOrEdit(
          ctx,
          `🎫 <b>NEW ${cat} TICKET — STEP 2/3</b>\n\nEnter a short subject for your request:`,
          { parse_mode: "HTML", reply_markup: buildCancelTicketKeyboard(lang) },
          true
        );
        return;
      }
      if (data === "ticket:list") {
        await renderUserTicketList(ctx, user.id, lang, true);
        return;
      }
      if (data.startsWith("ticket:view:")) {
        const id = Number.parseInt(data.split(":")[2], 10);
        await renderTicketThread(ctx, id, user.id, false, lang, true);
        return;
      }
      if (data.startsWith("ticket:reply:")) {
        const id = Number.parseInt(data.split(":")[2], 10);
        await db.setUserState(env.DB, user.id, "ticket_user_reply", { ticketId: id });
        await ctx.reply(`💬 Enter your reply for <b>Ticket #${id}</b>:`, {
          parse_mode: "HTML",
          reply_markup: buildCancelTicketKeyboard(lang),
        });
        return;
      }
      if (data.startsWith("ticket:close:")) {
        const id = Number.parseInt(data.split(":")[2], 10);
        const tk = await db.getSupportTicketById(env.DB, id);
        if (tk && Number(tk.user_id) === user.id) {
          await db.setSupportTicketStatus(env.DB, id, "CLOSED");
          await safeAnswerCallbackQuery(ctx, { text: `Ticket #${id} closed.` });
        }
        await renderTicketThread(ctx, id, user.id, false, lang, true);
        return;
      }
      if (data.startsWith("ticket:reopen:")) {
        const id = Number.parseInt(data.split(":")[2], 10);
        const tk = await db.getSupportTicketById(env.DB, id);
        if (tk && Number(tk.user_id) === user.id) {
          await db.setSupportTicketStatus(env.DB, id, "OPEN");
          await safeAnswerCallbackQuery(ctx, { text: `Ticket #${id} reopened.` });
        }
        await renderTicketThread(ctx, id, user.id, false, lang, true);
        return;
      }

      // Cancel in-progress flow via inline button
      if (data === "cancel_flow") {
        await db.clearUserState(env.DB, user.id);
        await replyOrEdit(ctx, dict.cancelled, { reply_markup: mainMenu(user.id, lang) }, true);
        return;
      }

      // Language Selector Menu
      if (data === "choose_lang") {
        await replyOrEdit(ctx, dict.chooseLanguage, { reply_markup: languageKeyboard() }, true);
        return;
      }

      const input = { ctx, lang };
      if (await tips(input) !== "unhandled") return;

    // Set Language
    if (data.startsWith("lang:")) {
      const newLang = data.split(":")[1] as Language;
      if (["si", "en", "ta"].includes(newLang)) {
        await db.setUserLanguage(env.DB, user.id, newLang);
        lang = newLang;
        dict = t(lang);
        await replyOrEdit(
          ctx,
          `${dict.languageChanged}\n\n${dict.mainMenuHeader}`,
          { reply_markup: mainMenu(user.id, lang) },
          true
        );
      }
      return;
    }

    if (await cashierButtons(input) !== "unhandled") return;

    // Registration
    if (data === "xbet") {
      db.recordAnalyticsEvent(env.DB, {
        eventName: "registration_view",
        userId: user.id,
        language: lang,
      }).catch(() => {});

      const link = env.XBET_LINK?.trim() || "";
      const promo = escapeCode(env.XBET_PROMO_CODE?.trim() || "");
      const text = `${dict.registrationHeader}\n\n${dict.registrationInstructions(promo)}`;

      const kb = new InlineKeyboard();
      if (link && link.startsWith("http")) {
        kb.url(dict.btnRegisterNow, link).row();
      }
      kb.text(dict.btnBack, "back");

      await replyOrEdit(
        ctx,
        text,
        { parse_mode: "Markdown", reply_markup: kb, link_preview_options: { is_disabled: true } },
        true
      );
      return;
    }

    // History
    if (data === "history") {
      const history = await db.getUserHistory(env.DB, user.id);
      const format = (rows: any[]) =>
        rows.length
          ? rows
              .map(
                (r) =>
                  `• ${r.status === "APPROVED" ? "✅" : r.status === "REJECTED" ? "❌" : "⏳"} ${r.status} — LKR ${Number(
                    r.amount
                  ).toLocaleString()} [${r.payment_method || "BANK"}] (${r.created_at.slice(0, 10)})`
              )
              .join("\n")
          : "_No records found_";
      const text = `📜 *${dict.btnHistory}*\n\n*💰 Deposits:*\n${format(
        history.deposits
      )}\n\n*💸 Withdrawals:*\n${format(history.withdrawals)}`;
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard().text(dict.btnBack, "back"),
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard().text(dict.btnBack, "back"),
        });
      }
      return;
    }

    // Referral Dashboard
    if (data === "referral" || data === "ref_refresh") {
      await renderReferralDashboard(ctx, user.id, true);
      return;
    }

    if (data === "user_dashboard") {
      const history = await db.getUserHistory(env.DB, user.id);
      const safety = await db.getSafetyPreferences(env.DB, user.id);
      const pending = [...history.deposits, ...history.withdrawals].filter((row: any) => row.status === "PENDING").length;
      const promoStatus = Number(safety?.promotional_messages ?? 0) === 1 ? "ON" : "OFF";
      const text = `📊 *MY DASHBOARD*\n━━━━━━━━━━━━━━━━━━━━\n⏳ Pending requests: *${pending}*\n📥 Deposits: *${history.deposits.length}*\n📤 Withdrawals: *${history.withdrawals.length}*\n🛡️ Promotions: *${promoStatus}*`;
      await ctx.editMessageText(text, { parse_mode: "Markdown", reply_markup: new InlineKeyboard().text("📜 Transaction history", "history").row().text("🎫 Create ticket", "support_ticket_help").row().text("⬅️ Back", "back") });
      return;
    }

    if (data === "support_ticket_help") {
      await db.setUserState(env.DB, user.id, "ticket_subject", {});
      await replyOrEdit(ctx, dict.ticketAskSubject, { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) }, true);
      return;
    }

    if (data === "safety_info") {
      await ctx.editMessageText("🛡️ *RESPONSIBLE GAMING*\n\n18+ only. Bet responsibly, never chase losses, and remember that tips do not guarantee outcomes. Set limits and take breaks. For self-exclusion or promotional opt-out, create a support ticket with `/ticket Safety request | ...`.", { parse_mode: "Markdown", reply_markup: new InlineKeyboard().text("🎫 Open safety ticket", "support_ticket_help").row().text("⬅️ Back", "back") });
      return;
    }

    // Automated FAQ Menu & Help Center
    if (data === "help" || data === "faq_menu") {
      await showFaqMenu(runtime, ctx, lang, true);
      return;
    }

    if (data === "faq:register") {
      const link = env.XBET_LINK?.trim() || "";
      const promo = escapeCode(env.XBET_PROMO_CODE?.trim() || "");
      const text = dict.faqAnsRegister(promo);
      const kb = new InlineKeyboard();
      if (link && link.startsWith("http")) {
        kb.url(dict.btnRegisterNow, link).row();
      }
      kb.text(dict.faqBtnMore, "faq_menu").text(dict.btnBack, "back");
      await replyOrEdit(
        ctx,
        text,
        { parse_mode: "Markdown", reply_markup: kb, link_preview_options: { is_disabled: true } },
        true
      );
      return;
    }

    if (data === "faq:limits") {
      const { min, max } = getTransactionLimits(env);
      const text = dict.faqAnsLimits(min, max);
      const kb = new InlineKeyboard()
        .text(dict.btnDeposit, "deposit")
        .text(dict.btnWithdraw, "withdraw")
        .row()
        .text(dict.faqBtnMore, "faq_menu")
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

    if (data === "faq:deposit") {
      const { min, max } = getTransactionLimits(env);
      const text = dict.faqAnsDeposit(min, max);
      const kb = new InlineKeyboard()
        .text(dict.btnDeposit, "deposit")
        .row()
        .text(dict.faqBtnMore, "faq_menu")
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

    if (data === "faq:withdraw") {
      const text = dict.faqAnsWithdraw();
      const kb = new InlineKeyboard()
        .text(dict.btnWithdraw, "withdraw")
        .row()
        .text(dict.faqBtnMore, "faq_menu")
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

    if (data === "faq:playerid") {
      const text = dict.faqAnsPlayerId();
      const kb = new InlineKeyboard()
        .text(dict.faqBtnMore, "faq_menu")
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

    if (data === "faq:time") {
      const text = dict.faqAnsProcessingTime();
      const kb = new InlineKeyboard()
        .text(dict.faqBtnMore, "faq_menu")
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

    // Back to main menu
    if (data === "back") {
      await db.clearUserState(env.DB, user.id);
      await ctx.editMessageText(dict.mainMenuHeader, {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }

    // ========== My ID / Account Info (inline button) ==========
    if (data === "id_info") {
      const text =
        `👤 *USER TELEGRAM INFO*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `• *ID:* \`${user.id}\`\n` +
        `• *Name:* ${escapeMarkdown(user.first_name || "User")}\n` +
        `• *Username:* ${user.username ? `@${escapeMarkdown(user.username)}` : "_None_"}\n` +
        `• *Language:* \`${lang.toUpperCase()}\`\n` +
        `• *Role:* ${adminIds.has(user.id) ? "👑 Admin" : "👤 Member"}`;
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: mainMenu(user.id, lang),
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: mainMenu(user.id, lang),
        });
      }
      return;
    }

    // ========== Share Bot (inline button) ==========
    if (data === "share_bot") {
      let botUsername = "fastxbetcash_bot";
      try {
        const me = await ctx.api.getMe();
        if (me.username) botUsername = me.username;
      } catch {
        // keep fallback username
      }
      const botLink = `https://t.me/${botUsername}`;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(botLink)}&text=${encodeURIComponent(
        "1XBet Cashier Bot හරහා ක්ෂණිකව Deposit & Withdrawal කරන්න! මෙතැනින් එක්වන්න:"
      )}`;
      const shareText =
        lang === "en"
          ? "📣 *Share this bot with your friends!*"
          : lang === "ta"
          ? "📣 *நண்பர்களுடன் இந்த பாட்டை பகிரவும்!*"
          : "📣 *මේ Bot එක ඔබේ යාළුවන් සමඟ Share කරන්න!*";
      const kb = new InlineKeyboard()
        .url("📣 Share Bot", shareUrl)
        .row()
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(shareText, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(shareText, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

    // ========== History Filters (deposits only / withdrawals only) ==========
    if (data.startsWith("hist_filt:")) {
      const which = data.split(":")[1];
      const history = await db.getUserHistory(env.DB, user.id);
      const rows = which === "withdrawals" ? history.withdrawals : history.deposits;
      const title = which === "withdrawals" ? "💸 *Withdrawals*" : "💰 *Deposits*";
      const format = (list: any[]) =>
        list.length
          ? list
              .map(
                (r) =>
                  `• ${r.status === "APPROVED" ? "✅" : r.status === "REJECTED" ? "❌" : "⏳"} ${r.status} — LKR ${Number(
                    r.amount
                  ).toLocaleString()} [${r.payment_method || "BANK"}] (${String(r.created_at).slice(0, 10)})`
              )
              .join("\n")
          : "_No records found_";
      const text = `📜 *${dict.btnHistory}*\n\n${title}:\n${format(rows)}`;
      const kb = new InlineKeyboard()
        .text("💰 Deposits", "hist_filt:deposits")
        .text("💸 Withdrawals", "hist_filt:withdrawals")
        .row()
        .text("📜 All", "history")
        .text(dict.btnBack, "back");
      try {
        await ctx.editMessageText(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      } catch {
        await ctx.reply(text, {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
      }
      return;
    }

      await admin(input);
    } finally {
      await safeAnswerCallbackQuery(ctx);
    }
  });
}
