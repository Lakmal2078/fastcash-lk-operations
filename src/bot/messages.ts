import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { t } from "../i18n";
import { backupReceiptToR2, R2FileMetadata } from "../r2Storage";
import { ANNOUNCEMENT_TEMPLATES, escapeHtml, isValidAnnouncementType } from "../telegram/templates";
import { escapeCode, getTransactionLimits, validateTransactionAmount } from "../utils";
import { hasAdminPermission } from "./accessControl";
import { formatBroadcastMessageHtml, type BroadcastDraft } from "./broadcastSystem";
import { createCashierDraftId, renderCashierReviewScreen } from "./cashierCallbacks";
import {
  buildPreviewKeyboard,
  buildPreviewMessageHtml,
  createDraftId,
  isDraftExpired,
  type ChannelPostDraft,
} from "./channelPostFlow";
import { BotRuntime, getUserLang } from "./context";
import { appendContactButtons, cancelKeyboard, quickAmountKeyboard, showFaqMenu } from "./keyboards";
import { getMethodDisplayName } from "./payments";
import { notifyUserOfSupportReply, renderTicketThread, type TicketCategory } from "./supportSystem";
import type { Transactions } from "./transactions";

export function registerMessages(runtime: BotRuntime, transactions: Transactions) {
  const { bot, env, adminIds, mainMenu } = runtime;

  const { notifyR2ScreenshotUploadToAdminChannel } = transactions;

  // ========== General message handler (Multi-step forms & Automated FAQ) ==========
  bot.on("message", async (ctx) => {
    const user = ctx.from;
    if (!user) return;

    let state: Awaited<ReturnType<typeof db.getUserState>> = null;
    try {
      state = await db.getUserState(env.DB, user.id);
    } catch (err) {
      console.warn("[Messages] getUserState D1 fallback to null:", err);
    }
    const lang = await getUserLang(env.DB, user.id);
    const dict = t(lang);

    const rawText = ctx.message.text?.trim() || "";
    const normalizedText = rawText.toLowerCase().replace(/^\//, "").replace(/@\w+$/, "").trim();

    // Cancel text check
    if (["cancel", "අවලංගු", "அவலங்கு", "ரத்து", "ரத்துசெய்"].includes(normalizedText)) {
      await db.clearUserState(env.DB, user.id);
      await ctx.reply(dict.cancelled, {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }

    // Telegram Menu button / command list often sends "Menu" or "Help" as plain text
    // (no leading slash). Route those explicitly so Menu never opens the FAQ.
    const menuAliases = new Set([
      "menu",
      "main",
      "mainmenu",
      "main menu",
      "මෙනු",
      "ප්‍රධාන මෙනුව",
      "முதன்மை மெனு",
      "மெனு",
    ]);
    const helpAliases = new Set([
      "help",
      "support",
      "faq",
      "සහාය",
      "උදව්",
      "உதவி",
    ]);
    if (menuAliases.has(normalizedText) || normalizedText === dict.mainMenuHeader.replace(/^[^\s]+\s/, "").trim().toLowerCase()) {
      await db.clearUserState(env.DB, user.id);
      await ctx.reply(dict.mainMenuHeader, {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }
    if (helpAliases.has(normalizedText)) {
      await db.clearUserState(env.DB, user.id);
      await showFaqMenu(runtime, ctx, lang, false);
      return;
    }

    // If user entered any slash command while in a state, clear the state
    if (state && ctx.message?.text?.trim().startsWith("/")) {
      await db.clearUserState(env.DB, user.id);
      await ctx.reply(dict.cancelled, {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }

    // Automated Response & FAQ intent matching for non-form messages
    if (!state) {
      // Privacy guard: NEVER auto-upload unprompted photos to R2 or forward to ADMIN_CHANNEL_ID.
      // Ask the user for explicit confirmation before treating a photo as a deposit receipt.
      if (ctx.message?.photo && ctx.message.photo.length > 0) {
        const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        await db.setUserState(env.DB, user.id, "pending_photo_confirm", {
          photo: fileId,
          createdAt: Date.now(),
        });
        const confirmPrompt =
          lang === "en"
            ? "📸 <b>Photo Received</b>\n\nWould you like to submit this photo as a <b>Deposit Receipt</b>?\n<i>Nothing has been stored or shared with admins yet.</i>"
            : lang === "ta"
            ? "📸 <b>புகைப்படம் பெறப்பட்டது</b>\n\nஇதை <b>வைப்பு ரசீதாக (Deposit Receipt)</b> சமர்ப்பிக்க விரும்புகிறீர்களா?\n<i>உங்கள் உறுதிப்படுத்தல் இன்றி எதுவும் சேமிக்கப்படவில்லை.</i>"
            : "📸 <b>ඡායාරූපයක් ලැබුණි</b>\n\nමෙය <b>තැන්පතු රිසිට්පතක් (Deposit Receipt)</b> ලෙස යොමු කිරීමට අවශ්‍යද?\n<i>ඔබ තහවුරු කරන තෙක් මෙය ගබඩා කිරීම හෝ Admin වෙත යැවීම සිදු නොකෙරේ.</i>";
        const kb = new InlineKeyboard()
          .text(lang === "en" ? "✅ Yes, Deposit Receipt" : lang === "ta" ? "✅ ஆம், வைப்பு ரசீது" : "✅ ඔව්, Deposit Receipt එකක්", "photo_confirm:receipt")
          .row()
          .text(lang === "en" ? "❌ No, Ignore Photo" : lang === "ta" ? "❌ இல்லை, புறக்கணி" : "❌ නැත, ඉවතලන්න", "photo_confirm:ignore");
        await ctx.reply(confirmPrompt, {
          parse_mode: "HTML",
          reply_markup: kb,
        });
        return;
      }

      const msgText = ctx.message?.text?.trim().toLowerCase() || "";
      if (!msgText) return;

      // If an unrecognized slash command reaches here, reply with a helpful prompt and main menu
      if (msgText.startsWith("/")) {
        await ctx.reply(dict.unknownCommand || "❓ නොදන්නා විධානයකි. කරුණාකර /menu භාවිත කරන්න.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      const { min, max } = getTransactionLimits(env);
      const promo = escapeCode(env.XBET_PROMO_CODE?.trim() || "");
      const link = env.XBET_LINK?.trim() || "";

      // 1. Question about 1XBet Registration
      if (
        msgText.includes("register") ||
        msgText.includes("registration") ||
        msgText.includes("signup") ||
        msgText.includes("sign up") ||
        msgText.includes("account") ||
        msgText.includes("acc") ||
        msgText.includes("ලියාපදිංචි") ||
        msgText.includes("රෙජිස්ටර්") ||
        msgText.includes("පොතක්") ||
        msgText.includes("ගිණුමක්") ||
        msgText.includes("பதிவு")
      ) {
        const kb = new InlineKeyboard();
        if (link && link.startsWith("http")) {
          kb.url(dict.btnRegisterNow, link).row();
        }
        kb.text(dict.faqBtnMore, "faq_menu").text(dict.btnBack, "back");
        await ctx.reply(dict.faqAnsRegister(promo), {
          parse_mode: "Markdown",
          reply_markup: kb,
          link_preview_options: { is_disabled: true },
        });
        return;
      }

      // 2. Question about Minimum / Maximum deposit / limits
      if (
        msgText.includes("minimum") ||
        msgText.includes("min") ||
        msgText.includes("maximum") ||
        msgText.includes("max") ||
        msgText.includes("limit") ||
        msgText.includes("limits") ||
        msgText.includes("අඩුම") ||
        msgText.includes("වැඩිම") ||
        msgText.includes("කීයද") ||
        msgText.includes("ගාන") ||
        msgText.includes("ගාණ") ||
        msgText.includes("සීමා") ||
        msgText.includes("ප්‍රමාණය") ||
        msgText.includes("குறைந்தபட்ச") ||
        msgText.includes("அதிகபட்ச")
      ) {
        const kb = new InlineKeyboard()
          .text(dict.btnDeposit, "deposit")
          .text(dict.btnWithdraw, "withdraw")
          .row()
          .text(dict.faqBtnMore, "faq_menu")
          .text(dict.btnBack, "back");
        await ctx.reply(dict.faqAnsLimits(min, max), {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
        return;
      }

      // 3. Question about Cash Deposit
      if (
        msgText.includes("deposit") ||
        msgText.includes("තැන්පතු") ||
        msgText.includes("තැන්පත්") ||
        msgText.includes("සල්ලි දාන්") ||
        msgText.includes("දාන්නෙ") ||
        msgText.includes("දාන්නේ") ||
        msgText.includes("ඩිපොසිට්") ||
        msgText.includes("வைப்பு")
      ) {
        const kb = new InlineKeyboard()
          .text(dict.btnDeposit, "deposit")
          .row()
          .text(dict.faqBtnMore, "faq_menu")
          .text(dict.btnBack, "back");
        await ctx.reply(dict.faqAnsDeposit(min, max), {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
        return;
      }

      // 4. Question about Cash Withdrawal
      if (
        msgText.includes("withdraw") ||
        msgText.includes("විත්ඩ්‍රෝ") ||
        msgText.includes("ලබාගන්න") ||
        msgText.includes("සල්ලි ගන්න") ||
        msgText.includes("ගන්නේ") ||
        msgText.includes("ගන්නෙ") ||
        msgText.includes("பணம் எடுக்க")
      ) {
        const kb = new InlineKeyboard()
          .text(dict.btnWithdraw, "withdraw")
          .row()
          .text(dict.faqBtnMore, "faq_menu")
          .text(dict.btnBack, "back");
        await ctx.reply(dict.faqAnsWithdraw(), {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
        return;
      }

      // 5. Question about Player ID
      if (
        msgText.includes("player id") ||
        msgText.includes("playerid") ||
        msgText.includes("user id") ||
        msgText.includes("userid") ||
        msgText.includes("id එක") ||
        msgText.includes("අංකය") ||
        msgText.includes("මගේ id") ||
        msgText.includes("ஐடி")
      ) {
        const kb = new InlineKeyboard()
          .text(dict.faqBtnMore, "faq_menu")
          .text(dict.btnBack, "back");
        await ctx.reply(dict.faqAnsPlayerId(), {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
        return;
      }

      // 6. Question about Processing time
      if (
        msgText.includes("time") ||
        msgText.includes("කාලය") ||
        msgText.includes("වෙලාව") ||
        msgText.includes("පරක්කු") ||
        msgText.includes("duration") ||
        msgText.includes("minutes") ||
        msgText.includes("hours") ||
        msgText.includes("කොච්චර වෙලා") ||
        msgText.includes("நேரம்")
      ) {
        const kb = new InlineKeyboard()
          .text(dict.faqBtnMore, "faq_menu")
          .text(dict.btnBack, "back");
        await ctx.reply(dict.faqAnsProcessingTime(), {
          parse_mode: "Markdown",
          reply_markup: kb,
        });
        return;
      }

      // 7. General inquiry or greeting -> show Automated FAQ & Support Menu
      await showFaqMenu(runtime, ctx, lang, false);
      return;
    }

    if (state.state === "channel_post_title" && ctx.message.text) {
      if (!hasAdminPermission(env, adminIds, user.id, "channel_post")) {
        await db.clearUserState(env.DB, user.id);
        return;
      }
      const draft = (state.data || {}) as Partial<ChannelPostDraft>;
      if (!draft.draftId || !isValidAnnouncementType(draft.templateType) || isDraftExpired(draft)) {
        await db.clearUserState(env.DB, user.id);
        await ctx.reply("⚠️ Channel post session expired. Please start again from the Admin Panel.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      const title = ctx.message.text.trim();
      if (!title) {
        await ctx.reply("⚠️ Title cannot be empty. Please enter a title:", {
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      if (title.length > 200) {
        await ctx.reply(`⚠️ Title is too long (${title.length}/200 characters). Please enter a shorter title:`, {
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }

      const updatedDraft: ChannelPostDraft = {
        draftId: draft.draftId,
        templateType: draft.templateType,
        title,
        content: typeof draft.content === "string" ? draft.content : "",
        createdAt: Date.now(),
        editingField: null,
      };

      if (draft.editingField === "title" && updatedDraft.content.trim().length > 0) {
        const preview = buildPreviewMessageHtml(updatedDraft);
        if (!preview.valid || !preview.previewHtml) {
          await ctx.reply(`⚠️ ${preview.error || "Message is too long."} Please shorten the title:`, {
            reply_markup: cancelKeyboard(lang),
          });
          return;
        }
        await db.setUserState(env.DB, user.id, "channel_post_preview", updatedDraft);
        await ctx.reply(preview.previewHtml, {
          parse_mode: "HTML",
          link_preview_options: { is_disabled: true },
          reply_markup: buildPreviewKeyboard(updatedDraft),
        });
        return;
      }

      const meta = ANNOUNCEMENT_TEMPLATES[updatedDraft.templateType];
      await db.setUserState(env.DB, user.id, "channel_post_body", updatedDraft);
      await ctx.reply(
        `${meta.emoji} Title saved: <b>${escapeHtml(title)}</b>\n\nStep 2/2: Enter the announcement <b>Content</b>.`,
        { parse_mode: "HTML", reply_markup: cancelKeyboard(lang) }
      );
      return;
    }

    if ((state.state === "channel_post_body" || state.state === "await_channel_post") && ctx.message.text) {
      if (!hasAdminPermission(env, adminIds, user.id, "channel_post")) {
        await db.clearUserState(env.DB, user.id);
        return;
      }
      const isLegacy = state.state === "await_channel_post";
      const prev = (state.data || {}) as Partial<ChannelPostDraft>;
      if (!isLegacy && (!prev.draftId || !isValidAnnouncementType(prev.templateType) || isDraftExpired(prev))) {
        await db.clearUserState(env.DB, user.id);
        await ctx.reply("⚠️ Channel post session expired. Please start again from the Admin Panel.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      const content = ctx.message.text.trim();
      if (!content) {
        await ctx.reply("⚠️ Content cannot be empty. Please enter your post content:", {
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }

      const draft: ChannelPostDraft = {
        draftId: !isLegacy && prev.draftId ? prev.draftId : createDraftId(),
        templateType: !isLegacy && isValidAnnouncementType(prev.templateType) ? prev.templateType : "custom",
        title: !isLegacy && typeof prev.title === "string" ? prev.title : "",
        content,
        createdAt: Date.now(),
        editingField: null,
      };

      const preview = buildPreviewMessageHtml(draft);
      if (!preview.valid || !preview.previewHtml) {
        await ctx.reply(`⚠️ ${preview.error || "Invalid announcement."} Please shorten or revise your content:`, {
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }

      await db.setUserState(env.DB, user.id, "channel_post_preview", draft);
      await ctx.reply(preview.previewHtml, {
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        reply_markup: buildPreviewKeyboard(draft),
      });
      return;
    }

    // Durable Broadcast System 2.0 text inputs (Title -> Content -> Preview)
    if (state.state === "bcast_title" && ctx.message.text) {
      if (!hasAdminPermission(env, adminIds, user.id, "broadcast")) return;
      const draft = (state.data || {}) as Partial<BroadcastDraft>;
      const title = ctx.message.text.trim().slice(0, 120);
      if (!title) {
        await ctx.reply("⚠️ Broadcast title cannot be empty.", { reply_markup: cancelKeyboard(lang) });
        return;
      }
      await db.setUserState(env.DB, user.id, "bcast_body", { ...draft, title, createdAt: Date.now() });
      await ctx.reply(`📢 Title saved: <b>${escapeHtml(title)}</b>\n\nStep 2/2: Enter the broadcast message content:`, {
        parse_mode: "HTML",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    if ((state.state === "bcast_body" || state.state === "await_broadcast") && ctx.message.text) {
      if (!hasAdminPermission(env, adminIds, user.id, "broadcast")) return;
      const prev = (state.data || {}) as Partial<BroadcastDraft>;
      const content = ctx.message.text.trim();
      if (!content) {
        await ctx.reply("⚠️ Broadcast message cannot be empty.", { reply_markup: cancelKeyboard(lang) });
        return;
      }
      const category = prev.category || "PROMOTIONAL";
      const draft: BroadcastDraft = {
        draftId: prev.draftId || createDraftId(),
        category,
        title: prev.title || "Official Announcement",
        content,
        createdAt: Date.now(),
      };
      const audience = await db.getEligibleBroadcastUserIds(env.DB, category);
      const previewHtml = formatBroadcastMessageHtml(draft.title, draft.content, category);
      await db.setUserState(env.DB, user.id, "bcast_preview", draft);

      const kb = new InlineKeyboard()
        .text(`✅ Queue & Send (${audience.eligible.length} users)`, `bcast:start:${draft.draftId}`)
        .row()
        .text("❌ Cancel", "admin_broadcast");

      await ctx.reply(
        [
          `👁️ <b>BROADCAST PREVIEW (${category})</b>`,
          `👥 Eligible Recipients: <b>${audience.eligible.length}</b> · 🛡️ Opted-Out/Excluded: <b>${audience.skipped}</b>`,
          "━━━━━━━━━━━━━━━━━━",
          previewHtml,
          "━━━━━━━━━━━━━━━━━━",
          "<i>Delivery runs durably in D1-backed batches via the 5-minute maintenance cron.</i>",
        ].join("\n"),
        { parse_mode: "HTML", reply_markup: kb }
      );
      return;
    }

    // Admin Transaction Search
    if (state.state === "admin_tx_search" && ctx.message.text) {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) return;
      const query = ctx.message.text.trim();
      await db.clearUserState(env.DB, user.id);
      const [deps, wds] = await Promise.all([
        db.getTransactionsFiltered(env.DB, "DEPOSIT", { status: "ALL", query, limit: 5, offset: 0 }),
        db.getTransactionsFiltered(env.DB, "WITHDRAWAL", { status: "ALL", query, limit: 5, offset: 0 }),
      ]);
      const lines = [`🔎 <b>SEARCH RESULTS FOR "${escapeHtml(query)}"</b>`, "━━━━━━━━━━━━━━━━━━"];
      if (deps.rows.length === 0 && wds.rows.length === 0) {
        lines.push("<i>No matching deposits or withdrawals found.</i>");
      } else {
        for (const r of deps.rows) {
          lines.push(`💰 DEP <b>#${r.id}</b> [${r.status}] · LKR ${Number(r.amount).toLocaleString()} · Player <code>${escapeHtml(r.player_id)}</code>`);
        }
        for (const r of wds.rows) {
          lines.push(`💸 WD <b>#${r.id}</b> [${r.status}] · LKR ${Number(r.amount).toLocaleString()} · Player <code>${escapeHtml(r.player_id)}</code>`);
        }
      }
      await ctx.reply(lines.join("\n"), {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text("🔎 Search Again", "admin_tx_search").text("⬅️ Admin Panel", "admin_panel"),
      });
      return;
    }

    // Two-Way Support Ticket User Reply
    if (state.state === "ticket_user_reply" && ctx.message.text) {
      const ticketId = Number(state.data?.ticketId || 0);
      const replyText = ctx.message.text.trim();
      await db.clearUserState(env.DB, user.id);
      const tk = await db.getSupportTicketById(env.DB, ticketId);
      if (!tk || Number(tk.user_id) !== user.id || !replyText) {
        await ctx.reply("⚠️ Could not add reply to this ticket.", { reply_markup: mainMenu(user.id, lang) });
        return;
      }
      await db.addSupportTicketMessage(env.DB, ticketId, "USER", user.id, replyText);
      await renderTicketThread(ctx, ticketId, user.id, false, lang, false);
      return;
    }

    // Two-Way Support Ticket Admin Reply
    if (state.state === "admin_ticket_reply" && ctx.message.text) {
      if (!hasAdminPermission(env, adminIds, user.id, "tickets")) return;
      const ticketId = Number(state.data?.ticketId || 0);
      const replyText = ctx.message.text.trim();
      await db.clearUserState(env.DB, user.id);
      const tk = await db.getSupportTicketById(env.DB, ticketId);
      if (!tk || !replyText) {
        await ctx.reply("⚠️ Support ticket not found.");
        return;
      }
      await db.addSupportTicketMessage(env.DB, ticketId, "ADMIN", user.id, replyText);
      const notified = await notifyUserOfSupportReply(runtime, ctx, Number(tk.user_id), ticketId, replyText);
      await ctx.reply(
        notified
          ? `✅ Reply saved &amp; user notified for <b>Ticket #${ticketId}</b>.`
          : `✅ Reply saved for <b>Ticket #${ticketId}</b>. User notification queued for retry.`,
        {
          parse_mode: "HTML",
          reply_markup: new InlineKeyboard().text("📋 View Ticket", `admin_tk:view:${ticketId}`).text("🎫 Queue", "admin_tickets"),
        }
      );
      return;
    }

    // ===== Deposit Flow & Confirm Deposit Flow =====
    // Step 1: Deposit Photo Validation
    if (state.state === "deposit_photo" || state.state === "confirm_deposit_photo") {
      if (!ctx.message.photo || ctx.message.photo.length === 0) {
        await ctx.reply(dict.invalidPhoto, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;

      let r2Meta: R2FileMetadata | null = null;
      if (state.state === "confirm_deposit_photo") {
        // Upload screenshot to R2 and send notification to ADMIN_CHANNEL_ID
        r2Meta = await backupReceiptToR2(env, env.BOT_TOKEN, fileId, `conf_${user.id}_${Date.now()}`);
        if (r2Meta) {
          const methodName = getMethodDisplayName(state.data?.method, lang);
          await notifyR2ScreenshotUploadToAdminChannel(ctx, user, r2Meta, {
            photoFileId: fileId,
            methodName,
          });
        }
      }

      const nextState =
        state.state === "confirm_deposit_photo"
          ? "confirm_deposit_player_id"
          : "deposit_player_id";
      await db.setUserState(env.DB, user.id, nextState, {
        ...state.data,
        photo: fileId,
        ...(r2Meta ? { r2Meta, r2Url: r2Meta.r2Url } : {}),
      });
      await ctx.reply(dict.photoReceived, {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    // Step 2: Deposit Player ID Validation
    if (
      (state.state === "deposit_player_id" || state.state === "confirm_deposit_player_id") &&
      ctx.message.text
    ) {
      const playerId = ctx.message.text.trim();
      if (!/^\d{6,20}$/.test(playerId) || /^0+$/.test(playerId)) {
        await ctx.reply(dict.invalidPlayerId, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      if (state.data?.editingFromReview && state.data?.amount) {
        const reviewDraft = {
          ...state.data,
          draftId: state.data?.draftId || createCashierDraftId(),
          createdAt: Date.now(),
          playerId,
          editingFromReview: false,
        };
        await db.setUserState(env.DB, user.id, "deposit_review", reviewDraft);
        await renderCashierReviewScreen(ctx, "DEPOSIT", reviewDraft, lang);
        return;
      }
      const { min, max } = getTransactionLimits(env);
      const prefillAmount =
        typeof state.data?.prefillAmount === "number" && Number.isFinite(state.data.prefillAmount)
          ? state.data.prefillAmount
          : null;
      if (prefillAmount !== null) {
        const prefillCheck = validateTransactionAmount(String(prefillAmount), min, max);
        const personalCap = prefillCheck.valid
          ? await db.checkPersonalDepositLimit(env.DB, user.id, prefillCheck.amount)
          : { exceeded: true, limitLkr: null };
        if (prefillCheck.valid && !personalCap.exceeded) {
          const reviewDraft = {
            ...state.data,
            draftId: state.data?.draftId || createCashierDraftId(),
            createdAt: Date.now(),
            playerId,
            amount: prefillCheck.amount,
            editingFromReview: false,
          };
          await db.setUserState(env.DB, user.id, "deposit_review", reviewDraft);
          await renderCashierReviewScreen(ctx, "DEPOSIT", reviewDraft, lang);
          return;
        }
      }
      const nextState =
        state.state === "confirm_deposit_player_id"
          ? "confirm_deposit_amount"
          : "deposit_amount";
      await db.setUserState(env.DB, user.id, nextState, { ...state.data, playerId, createdAt: Date.now() });
      await ctx.reply(`STEP 4 OF 5 — AMOUNT\n\n${dict.depositStepAmount(playerId, min, max)}`, {
        parse_mode: "Markdown",
        reply_markup: quickAmountKeyboard("dep_amt", lang, min, max),
      });
      return;
    }

    // Step 3: Deposit Amount Validation -> Final Review (Step 5 of 5)
    if (
      (state.state === "deposit_amount" || state.state === "confirm_deposit_amount") &&
      ctx.message.text
    ) {
      const { min, max } = getTransactionLimits(env);
      const validation = validateTransactionAmount(ctx.message.text, min, max);

      if (!validation.valid) {
        if (validation.error === "BELOW_MIN") {
          await ctx.reply(dict.amountBelowMin(min), {
            parse_mode: "Markdown",
            reply_markup: cancelKeyboard(lang),
          });
        } else if (validation.error === "ABOVE_MAX") {
          await ctx.reply(dict.amountAboveMax(max), {
            parse_mode: "Markdown",
            reply_markup: cancelKeyboard(lang),
          });
        } else {
          await ctx.reply(dict.invalidAmount, {
            parse_mode: "Markdown",
            reply_markup: cancelKeyboard(lang),
          });
        }
        return;
      }

      const personalCap = await db.checkPersonalDepositLimit(env.DB, user.id, validation.amount);
      if (personalCap.unavailable) {
        await ctx.reply(
          "🛡️ Safety check is temporarily unavailable, so new deposits are paused right now. Please try again shortly. Withdrawals and Support remain available.",
          { reply_markup: cancelKeyboard(lang) }
        );
        return;
      }
      if (personalCap.exceeded && personalCap.limitLkr != null) {
        const capMsg =
          lang === "en"
            ? `🛡️ This amount exceeds your personal responsible-gaming deposit limit of *LKR ${personalCap.limitLkr.toLocaleString()}*. Please enter a lower amount or update your limit in Safety settings.`
            : lang === "ta"
            ? `🛡️ இந்தத் தொகை உங்கள் தனிப்பட்ட வைப்பு வரம்பான *LKR ${personalCap.limitLkr.toLocaleString()}*-ஐ மீறுகிறது. குறைந்த தொகையை உள்ளிடவும்.`
            : `🛡️ මෙම මුදල ඔබ විසින් සකසා ඇති පුද්ගලික තැන්පතු සීමාව (*LKR ${personalCap.limitLkr.toLocaleString()}*) ඉක්මවයි. කරුණාකර අඩු මුදලක් ඇතුළත් කරන්න.`;
        await ctx.reply(capMsg, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }

      const reviewDraft = {
        ...state.data,
        draftId: state.data?.draftId || createCashierDraftId(),
        createdAt: Date.now(),
        amount: validation.amount,
        editingFromReview: false,
      };
      await db.setUserState(env.DB, user.id, "deposit_review", reviewDraft);
      await renderCashierReviewScreen(ctx, "DEPOSIT", reviewDraft, lang);
      return;
    }

    // ===== Withdraw Flow =====
    // Step 1: Destination Account / Wallet Details
    if (state.state === "withdraw_details" && ctx.message.text) {
      const destinationAccount = ctx.message.text.trim();
      if (!destinationAccount || destinationAccount.length < 4) {
        await ctx.reply(dict.invalidAccountDetails, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      await db.setUserState(env.DB, user.id, "withdraw_player_id", {
        ...state.data,
        destinationAccount,
      });
      await ctx.reply(dict.withdrawStepPlayerId(destinationAccount), {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    // Step 2: Withdraw Player ID Validation
    if (state.state === "withdraw_player_id" && ctx.message.text) {
      const playerId = ctx.message.text.trim();
      if (!/^\d{6,20}$/.test(playerId) || /^0+$/.test(playerId)) {
        await ctx.reply(dict.invalidPlayerId, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      if (state.data?.editingFromReview && state.data?.amount && (state.data?.securityCodeHash || state.data?.securityCode)) {
        const reviewDraft = {
          ...state.data,
          draftId: state.data?.draftId || createCashierDraftId(),
          createdAt: Date.now(),
          playerId,
          editingFromReview: false,
        };
        await db.setUserState(env.DB, user.id, "withdraw_review", reviewDraft);
        await renderCashierReviewScreen(ctx, "WITHDRAWAL", reviewDraft, lang);
        return;
      }
      await db.setUserState(env.DB, user.id, "withdraw_amount", {
        ...state.data,
        playerId,
        createdAt: Date.now(),
      });
      const { min, max } = getTransactionLimits(env);
      await ctx.reply(`STEP 4 OF 5 — AMOUNT\n\n${dict.withdrawStepAmount(playerId, min, max)}`, {
        parse_mode: "Markdown",
        reply_markup: quickAmountKeyboard("wd_amt", lang, min, max),
      });
      return;
    }

    // Step 3: Withdraw Amount Validation
    if (state.state === "withdraw_amount" && ctx.message.text) {
      const { min, max } = getTransactionLimits(env);
      const validation = validateTransactionAmount(ctx.message.text, min, max);

      if (!validation.valid) {
        if (validation.error === "BELOW_MIN") {
          await ctx.reply(dict.amountBelowMin(min), {
            parse_mode: "Markdown",
            reply_markup: cancelKeyboard(lang),
          });
        } else if (validation.error === "ABOVE_MAX") {
          await ctx.reply(dict.amountAboveMax(max), {
            parse_mode: "Markdown",
            reply_markup: cancelKeyboard(lang),
          });
        } else {
          await ctx.reply(dict.invalidAmount, {
            parse_mode: "Markdown",
            reply_markup: cancelKeyboard(lang),
          });
        }
        return;
      }

      const amount = validation.amount;
      if (state.data?.editingFromReview && (state.data?.securityCodeHash || state.data?.securityCode)) {
        const reviewDraft = {
          ...state.data,
          draftId: state.data?.draftId || createCashierDraftId(),
          createdAt: Date.now(),
          amount,
          editingFromReview: false,
        };
        await db.setUserState(env.DB, user.id, "withdraw_review", reviewDraft);
        await renderCashierReviewScreen(ctx, "WITHDRAWAL", reviewDraft, lang);
        return;
      }

      await db.setUserState(env.DB, user.id, "withdraw_code", { ...state.data, amount, createdAt: Date.now() });
      await ctx.reply(dict.withdrawStepCode(amount), {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    // Step 4: Withdraw Security Code Validation -> Final Review (Step 5 of 5)
    if (state.state === "withdraw_code" && ctx.message.text) {
      const code = ctx.message.text.trim();
      if (!code || code.length < 3 || code.length > 100) {
        await ctx.reply(dict.invalidSecurityCode, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }

      const pepper = (env.SECURITY_CODE_PEPPER || "").trim();
      if (!pepper || pepper.length < 16) {
        console.error("[Withdrawal] SECURITY_CODE_PEPPER is missing or too short");
        await db.clearUserState(env.DB, user.id);
        await ctx.reply("Service configuration error. Please try again later.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      const securityCodeHash = await db.hashSecurityCode(code, pepper);
      const securityCodeMasked = code.length > 2 ? `****${code.slice(-2)}` : "****";
      const { securityCode: _legacyPlaintext, ...restStateData } = state.data || {};

      const reviewDraft = {
        ...restStateData,
        draftId: state.data?.draftId || createCashierDraftId(),
        createdAt: Date.now(),
        securityCodeHash,
        securityCodeMasked,
        editingFromReview: false,
      };
      await db.setUserState(env.DB, user.id, "withdraw_review", reviewDraft);
      await renderCashierReviewScreen(ctx, "WITHDRAWAL", reviewDraft, lang);
      return;
    }

    // Support Ticket Step 1: Subject
    if (state.state === "ticket_subject" && ctx.message.text) {
      const subject = ctx.message.text.trim();
      if (subject.length < 3 || subject.length > 120) {
        await ctx.reply(dict.ticketInvalidSubject, { reply_markup: cancelKeyboard(lang) });
        return;
      }
      await db.setUserState(env.DB, user.id, "ticket_message", {
        category: (state.data?.category || "GENERAL") as TicketCategory,
        subject,
      });
      await ctx.reply(dict.ticketAskMessage, { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
      return;
    }

    // Support Ticket Step 2: Message
    if (state.state === "ticket_message" && ctx.message.text) {
      const message = ctx.message.text.trim();
      if (message.length < 5 || message.length > 1500) {
        await ctx.reply(dict.ticketInvalidMessage, { reply_markup: cancelKeyboard(lang) });
        return;
      }
      const subject = String(state.data?.subject || "General Support");
      const category = (state.data?.category || "GENERAL") as TicketCategory;
      await db.clearUserState(env.DB, user.id);
      const id = await db.createSupportTicket(env.DB, user.id, subject, category, message);
      if (id > 0) {
        await db.addSupportTicketMessage(env.DB, id, "USER", user.id, message).catch(() => {});
      }
      const kb = runtime.config.whatsappUrl
        ? appendContactButtons(new InlineKeyboard().text("📋 View Ticket", `ticket:view:${id}`).row().text(dict.btnBack, "back"), lang, runtime.config)
        : new InlineKeyboard().text("📋 View Ticket", `ticket:view:${id}`).row().text(dict.btnBack, "support_menu");
      await ctx.reply(dict.ticketCreated(id), { parse_mode: "Markdown", reply_markup: kb });
      return;
    }
  });
}
