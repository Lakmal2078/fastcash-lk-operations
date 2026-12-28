import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { t } from "../i18n";
import { backupReceiptToR2 } from "../r2Storage";
import { escapeCode, getTransactionLimits } from "../utils";
import { BotRuntime, getUserLang } from "./context";
import { appendContactButtons, cancelKeyboard, confirmDepositKeyboard, paymentMethodKeyboard, showFaqMenu } from "./keyboards";
import { renderSafetyAndNotificationsPanel } from "./safetyPanel";
import type { TipsViews } from "./tipsViews";
import { renderTransactionTracker } from "./tracker";
import type { Transactions } from "./transactions";

export function registerCommands(runtime: BotRuntime, views: TipsViews, transactions: Transactions) {
  const { bot, env, config, mainMenu } = runtime;

  const { showFreeTipsView, showLiveScoresView, showBestOddsView, showTipsPerformanceView } = views;
  const { notifyR2ScreenshotUploadToAdminChannel } = transactions;

  // ========== /tips and /freetips commands ==========
  bot.command(["tips", "freetips"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    await showFreeTipsView(ctx, lang, false);
  });

  // ========== /scores and /livescores commands ==========
  bot.command(["scores", "livescores"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    await showLiveScoresView(ctx, lang, false, false);
  });

  // ========== /odds and /bestodds commands ==========
  bot.command(["odds", "bestodds"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const sportQuery = typeof ctx.match === "string" ? ctx.match.trim().slice(0, 60) : "";
    await showBestOddsView(ctx, lang, false, sportQuery, false);
  });

  // ========== /roi and /results commands ==========
  bot.command(["roi", "results"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    await showTipsPerformanceView(ctx, lang, false);
  });

  // ========== /help, /support, /faq commands ==========
  bot.command(["help", "support", "faq"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    await showFaqMenu(runtime, ctx, lang, false);
  });

  // ========== /deposit command ==========
  bot.command("deposit", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id).catch(() => ({ restricted: false }));
    if (restricted.restricted) {
      await ctx.reply(
        "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting. Withdrawals and Support remain fully available.",
        { reply_markup: mainMenu(user.id, lang) }
      );
      return;
    }
    const dict = t(lang);
    await ctx.reply(`STEP 1 OF 5 — METHOD\n\n${dict.selectDepositMethod}`, {
      parse_mode: "Markdown",
      reply_markup: paymentMethodKeyboard("pay_dep", lang),
    });
  });

  // ========== /confirm_deposit and /confirm commands ==========
  bot.command(["confirm_deposit", "confirm"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id).catch(() => ({ restricted: false }));
    if (restricted.restricted) {
      await ctx.reply(
        "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting.",
        { reply_markup: mainMenu(user.id, lang) }
      );
      return;
    }
    const dict = t(lang);

    // If user uploaded a screenshot photo with the command as caption
    if (ctx.message?.photo && ctx.message.photo.length > 0) {
      const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;

      // Upload screenshot to R2 and send notification to ADMIN_CHANNEL_ID
      const r2Meta = await backupReceiptToR2(env, env.BOT_TOKEN, fileId, `conf_${user.id}_${Date.now()}`);
      if (r2Meta) {
        await notifyR2ScreenshotUploadToAdminChannel(ctx, user, r2Meta, { photoFileId: fileId });
      }

      await db.setUserState(env.DB, user.id, "confirm_deposit_player_id", {
        method: "BOC",
        photo: fileId,
        r2Meta,
        r2Url: r2Meta?.r2Url || null,
        isConfirmationWorkflow: true,
      });
      await ctx.reply(dict.photoReceived, {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    await db.setUserState(env.DB, user.id, "confirm_deposit_photo", {
      method: "BOC",
      isConfirmationWorkflow: true,
    });
    await ctx.reply(dict.confirmDepositPrompt, {
      parse_mode: "Markdown",
      reply_markup: confirmDepositKeyboard(lang),
    });
  });

  // ========== /withdraw command ==========
  bot.command("withdraw", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    await ctx.reply(dict.selectWithdrawMethod, {
      parse_mode: "Markdown",
      reply_markup: paymentMethodKeyboard("pay_wd", lang),
    });
  });

  // ========== /register and /xbet command ==========
  bot.command(["register", "xbet"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);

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

    await ctx.reply(text, {
      parse_mode: "Markdown",
      reply_markup: kb,
      link_preview_options: { is_disabled: true },
    });
  });

  // ========== /history and /transactions command ==========
  bot.command(["history", "transactions"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    const history = await db.getUserHistory(env.DB, user.id);
    const format = (rows: any[]) =>
      rows.length
        ? rows
            .map(
              (r) =>
                `• ${r.status === "APPROVED" ? "✅" : r.status === "REJECTED" ? "❌" : "⏳"} ${r.status} — LKR ${Number(
                  r.amount
                ).toLocaleString()} [${r.payment_method || "BANK"}] (${String(r.created_at).slice(0, 10)})`
            )
            .join("\n")
        : "_No records found_";
    const text = `📜 *${dict.btnHistory}*\n\n*💰 Deposits:*\n${format(
      history.deposits
    )}\n\n*💸 Withdrawals:*\n${format(history.withdrawals)}`;
    const kb = new InlineKeyboard()
      .text("💰 Deposits", "hist_filt:deposits")
      .text("💸 Withdrawals", "hist_filt:withdrawals")
      .row()
      .text("🔄 Refresh", "history")
      .text(dict.btnBack, "back");
    await ctx.reply(text, {
      parse_mode: "Markdown",
      reply_markup: kb,
    });
  });

  // ========== User dashboard / support / responsible gaming ==========
  bot.command(["dashboard", "account"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    const _profile = await db.getUser(env.DB, user.id);
    const history = await db.getUserHistory(env.DB, user.id);
    const safety = await db.getSafetyPreferences(env.DB, user.id);
    const pending = [...history.deposits, ...history.withdrawals].filter((row: any) => row.status === "PENDING").length;
    const text = lang === "en"
      ? `📊 *MY DASHBOARD*\n\n👤 Telegram ID: \`${user.id}\`\n🌐 Language: ${lang.toUpperCase()}\n⏳ Pending requests: ${pending}\n📥 Deposits: ${history.deposits.length}\n📤 Withdrawals: ${history.withdrawals.length}\n🛡️ Promotions: ${safety?.promotional_messages === 0 ? "OFF" : "ON"}`
      : lang === "ta"
      ? `📊 *என் டாஷ்போர்டு*\n\n👤 Telegram ID: \`${user.id}\`\n🌐 மொழி: ${lang.toUpperCase()}\n⏳ நிலுவை கோரிக்கைகள்: ${pending}\n📥 வைப்பு: ${history.deposits.length}\n📤 பணம் பெறுதல்: ${history.withdrawals.length}`
      : `📊 *මගේ Dashboard*\n\n👤 Telegram ID: \`${user.id}\`\n🌐 භාෂාව: ${lang.toUpperCase()}\n⏳ Pending requests: ${pending}\n📥 Deposits: ${history.deposits.length}\n📤 Withdrawals: ${history.withdrawals.length}\n🛡️ Promotions: ${safety?.promotional_messages === 0 ? "OFF" : "ON"}`;
    await ctx.reply(text, { parse_mode: "Markdown", reply_markup: mainMenu(user.id, lang) });
  });

  bot.command("ticket", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    const contacts = config.whatsappUrl ? { reply_markup: appendContactButtons(new InlineKeyboard(), lang, config) } : {};
    const raw = String(ctx.match || "").trim();
    const [subject, ...messageParts] = raw.split("|");
    if (!subject?.trim() || !messageParts.join("|").trim()) {
      await db.setUserState(env.DB, user.id, "ticket_subject", {});
      const promptKb = config.whatsappUrl
        ? appendContactButtons(cancelKeyboard(lang), lang, config)
        : cancelKeyboard(lang);
      await ctx.reply(dict.ticketAskSubject, {
        parse_mode: "Markdown",
        reply_markup: promptKb,
      });
      return;
    }
    const id = await db.createSupportTicket(env.DB, user.id, subject, "GENERAL", messageParts.join("|"));
    if (id > 0) {
      await db.addSupportTicketMessage(env.DB, id, "USER", user.id, messageParts.join("|")).catch(() => {});
    }
    await ctx.reply(dict.ticketCreated(id), { parse_mode: "Markdown", ...contacts });
  });

  // ========== /track command (Real DB-verified transaction tracker) ==========
  bot.command("track", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const raw = String(ctx.match || "").trim().replace(/^#/, "");
    const parsedId = /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : null;
    await renderTransactionTracker(ctx, user.id, lang, parsedId, false);
  });

  bot.command("limits", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);
    const { min, max } = getTransactionLimits(env);
    const kb = new InlineKeyboard()
      .text(dict.btnDeposit, "deposit")
      .text(dict.btnWithdraw, "withdraw")
      .row()
      .text(dict.btnBack, "back");
    await ctx.reply(dict.faqAnsLimits(min, max), { parse_mode: "Markdown", reply_markup: kb });
  });

  bot.command("safety", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    // Viewing /safety NEVER auto-confirms age; user must explicitly confirm via button
    await renderSafetyAndNotificationsPanel(ctx, user.id, lang, false);
  });

  // ========== /app command (FAST X CASH Telegram Mini App launcher) ==========
  bot.command("app", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const base = (env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");
    if (!base.startsWith("https://")) {
      await ctx.reply(
        lang === "en"
          ? "📱 Mini App requires an HTTPS deployment URL. Use /menu for all bot services."
          : lang === "ta"
          ? "📱 Mini App-க்கு HTTPS URL தேவை. அனைத்து சேவைகளுக்கும் /menu பயன்படுத்தவும்."
          : "📱 Mini App සඳහා HTTPS URL එකක් අවශ්‍යයි. සියලුම සේවා සඳහා /menu භාවිතා කරන්න."
      );
      return;
    }
    const label =
      lang === "en"
        ? "📱 Open FAST X CASH Mini App"
        : lang === "ta"
        ? "📱 FAST X CASH Mini App திறக்கவும்"
        : "📱 FAST X CASH Mini App විවෘත කරන්න";
    const text =
      lang === "en"
        ? "📱 *FAST X CASH Mini App*\n\nView your account overview, live transaction tracker, sports intelligence, referrals, and support tickets in one place."
        : lang === "ta"
        ? "📱 *FAST X CASH Mini App*\n\nகணக்கு சுருக்கம், பரிவர்த்தனை நிலை, விளையாட்டு தகவல்கள் மற்றும் ஆதரவு டிக்கெட்டுகளை ஒரே இடத்தில் பார்க்கவும்."
        : "📱 *FAST X CASH Mini App*\n\nඔබගේ ගිණුම් සාරාංශය, ගනුදෙනු තත්ත්වය, ක්‍රීඩා තොරතුරු, Referrals සහ Support Tickets එකම තැනකින් බලන්න.";
    const kb = new InlineKeyboard()
      .webApp(label, `${base}/miniapp`)
      .row()
      .text(t(lang).btnBack, "back");
    await ctx.reply(text, { parse_mode: "Markdown", reply_markup: kb });
  });
}
