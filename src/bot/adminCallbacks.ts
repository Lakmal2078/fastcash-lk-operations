import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { Language, t } from "../i18n";
import { cleanupOldR2Logs } from "../logCleanup";
import { logTransactionAudit } from "../logger";
import { logEvent } from "../observability";
import { checkTelegramSystemHealth } from "../telegramStatus";
import {
  ANNOUNCEMENT_TEMPLATES,
  buildPublicChannelMessageLink,
  escapeHtml,
  isValidAnnouncementType,
  resolvePublicChannelTarget,
} from "../telegram/templates";
import { escapeCode, escapeMarkdown } from "../utils";
import { hasAdminPermission, safeAnswerCallbackQuery } from "./accessControl";
import { formatAdminStats, renderAdminPanel } from "./adminCommands";
import {
  buildBroadcastStatusKeyboard,
  formatBroadcastMessageHtml,
  processPendingBroadcastChunks,
  processPendingNotifications,
  renderBroadcastHub,
  renderBroadcastStatusHtml,
  type BroadcastCategory,
  type BroadcastDraft,
} from "./broadcastSystem";
import {
  buildPreviewKeyboard,
  buildPreviewMessageHtml,
  buildTemplateSelectKeyboard,
  createDraftId,
  isDraftExpired,
  type ChannelPostDraft,
} from "./channelPostFlow";
import type { BotRuntime, CallbackInput } from "./context";
import { cancelKeyboard } from "./keyboards";
import { renderTicketThread, ticketStatusBadge } from "./supportSystem";

export function createAdminCallbacks(runtime: BotRuntime) {
  const { env, adminIds } = runtime;

  return async ({ ctx, lang }: CallbackInput) => {
    const data = ctx.callbackQuery.data;
    const user = ctx.from;

    // ========== Admin Control Panel 2.0 ==========
    if (data === "admin_panel") {
      if (!hasAdminPermission(env, adminIds, user.id, "panel")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      await renderAdminPanel(ctx, user.id, true, adminIds);
      return;
    }

    // ========== Admin Paginated Transaction Management & Search ==========
    if (data === "admin_tx_search") {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      await db.setUserState(env.DB, user.id, "admin_tx_search", { createdAt: Date.now() });
      await ctx.reply("🔎 Enter a Transaction ID, Telegram User ID, Username, or Player ID to search:", {
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    if (data.startsWith("admin_tx:")) {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const [, kindRaw, statusRaw = "PENDING", pageRaw = "0"] = data.split(":");
      const kind = kindRaw === "WD" ? "WITHDRAWAL" : "DEPOSIT";
      const status = (["ALL", "PENDING", "APPROVED", "REJECTED"].includes(statusRaw) ? statusRaw : "PENDING") as
        | "ALL"
        | "PENDING"
        | "APPROVED"
        | "REJECTED";
      const page = Math.max(0, Number.parseInt(pageRaw, 10) || 0);
      const pageSize = 5;

      const { rows, total } = await db.getTransactionsFiltered(env.DB, kind, {
        status,
        limit: pageSize,
        offset: page * pageSize,
      });

      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const lines = [
        `📋 <b>${kind === "DEPOSIT" ? "DEPOSITS" : "WITHDRAWALS"} — ${status}</b>`,
        `Page ${page + 1} / ${totalPages} (Total: ${total})`,
        "━━━━━━━━━━━━━━━━━━",
      ];

      if (rows.length === 0) {
        lines.push("<i>No matching transactions found.</i>");
      } else {
        for (const row of rows) {
          const icon = row.status === "APPROVED" ? "✅" : row.status === "REJECTED" ? "❌" : "⏳";
          lines.push(
            `${icon} <b>#${row.id}</b> · LKR ${Number(row.amount || 0).toLocaleString()} [${escapeHtml(row.payment_method || "BANK")}]\n` +
              `   User: ${escapeHtml(row.username || String(row.user_id))} · Player: <code>${escapeHtml(row.player_id)}</code>`
          );
        }
      }

      const kb = new InlineKeyboard()
        .text(status === "PENDING" ? "• Pending" : "Pending", `admin_tx:${kindRaw}:PENDING:0`)
        .text(status === "APPROVED" ? "• Approved" : "Approved", `admin_tx:${kindRaw}:APPROVED:0`)
        .text(status === "REJECTED" ? "• Rejected" : "Rejected", `admin_tx:${kindRaw}:REJECTED:0`)
        .row();

      for (const row of rows) {
        if (row.status === "PENDING") {
          const pfx = kind === "DEPOSIT" ? "dep" : "wd";
          kb.text(`✅ #${row.id}`, `${pfx}:approve:${row.id}`)
            .text(`❌ #${row.id}`, `${pfx}:rejask:${row.id}`)
            .row();
        }
      }

      const navRow: Array<{ text: string; data: string }> = [];
      if (page > 0) navRow.push({ text: "⬅️ Prev", data: `admin_tx:${kindRaw}:${status}:${page - 1}` });
      if ((page + 1) * pageSize < total) navRow.push({ text: "Next ➡️", data: `admin_tx:${kindRaw}:${status}:${page + 1}` });
      if (navRow.length > 0) {
        for (const btn of navRow) kb.text(btn.text, btn.data);
        kb.row();
      }
      kb.text("🔎 Search", "admin_tx_search").text("⬅️ Admin Panel", "admin_panel");

      await ctx.editMessageText(lines.join("\n"), { parse_mode: "HTML", reply_markup: kb }).catch(() =>
        ctx.reply(lines.join("\n"), { parse_mode: "HTML", reply_markup: kb })
      );
      return;
    }

    // ========== Admin Support Ticket Queue ==========
    if (data === "admin_tickets") {
      if (!hasAdminPermission(env, adminIds, user.id, "tickets")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const tickets = await db.getSupportTickets(env.DB);
      const openFirst = tickets.filter((tk) => tk.status !== "CLOSED").slice(0, 8);
      const kb = new InlineKeyboard();
      for (const tk of openFirst) {
        kb.text(`${ticketStatusBadge(tk.status)} #${tk.id} · ${String(tk.subject || "").slice(0, 26)}`, `admin_tk:view:${tk.id}`).row();
      }
      kb.text("🔄 Refresh", "admin_tickets").text("⬅️ Admin Panel", "admin_panel");

      const text =
        openFirst.length > 0
          ? `🎫 <b>OPEN SUPPORT TICKETS (${openFirst.length})</b>\n\nSelect a ticket to view thread &amp; reply:`
          : "🎫 <b>SUPPORT TICKETS</b>\n\n✅ No open tickets at the moment.";
      await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: kb }).catch(() =>
        ctx.reply(text, { parse_mode: "HTML", reply_markup: kb })
      );
      return;
    }

    if (data.startsWith("admin_tk:")) {
      if (!hasAdminPermission(env, adminIds, user.id, "tickets")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const [, act, idStr] = data.split(":");
      const ticketId = Number.parseInt(idStr, 10);
      if (act === "view") {
        await renderTicketThread(ctx, ticketId, user.id, true, lang, true);
        return;
      }
      if (act === "reply") {
        await db.setUserState(env.DB, user.id, "admin_ticket_reply", { ticketId, createdAt: Date.now() });
        await ctx.reply(`💬 Enter your support reply for <b>Ticket #${ticketId}</b>:`, {
          parse_mode: "HTML",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      if (act === "close") {
        await db.setSupportTicketStatus(env.DB, ticketId, "CLOSED");
        await safeAnswerCallbackQuery(ctx, { text: `Ticket #${ticketId} closed.` });
        await renderTicketThread(ctx, ticketId, user.id, true, lang, true);
        return;
      }
      if (act === "reopen") {
        await db.setSupportTicketStatus(env.DB, ticketId, "OPEN");
        await safeAnswerCallbackQuery(ctx, { text: `Ticket #${ticketId} reopened.` });
        await renderTicketThread(ctx, ticketId, user.id, true, lang, true);
        return;
      }
      return;
    }

    // ========== System Health Dashboard ==========
    if (data === "admin_health") {
      if (!hasAdminPermission(env, adminIds, user.id, "health")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const h = await checkTelegramSystemHealth(env);
      const badge = (ok: boolean) => (ok ? "✅" : "⚠️");
      const text = [
        "🩺 <b>TELEGRAM SYSTEM HEALTH</b>",
        `Overall: <b>${h.overallStatus.toUpperCase()}</b>`,
        "━━━━━━━━━━━━━━━━━━",
        `${badge(h.botApi.ok)} Bot API: ${escapeHtml(h.botApi.message)}`,
        `${badge(h.webhook.ok)} Webhook: ${h.webhook.urlConfigured ? "Configured" : "Unset"} · Pending: <b>${h.webhook.pendingUpdateCount}</b>${h.webhook.lastErrorMessage ? `\n   Last error: <i>${escapeHtml(h.webhook.lastErrorMessage.slice(0, 100))}</i>` : ""}`,
        `${badge(h.publicChannel.ok)} Public Channel: ${escapeHtml(h.publicChannel.detail)}`,
        `${badge(h.adminChannel.ok)} Admin Channel: ${escapeHtml(h.adminChannel.detail)}`,
        `${badge(h.database.ok)} D1 Database: ${escapeHtml(h.database.detail)}`,
        `${badge(h.r2Storage.ok)} R2 Storage: ${escapeHtml(h.r2Storage.detail)}`,
        "━━━━━━━━━━━━━━━━━━",
        `📢 Broadcast Queue: <b>${h.queues.pendingBroadcastJobs}</b>`,
        `⚠️ Failed Notifications: <b>${h.queues.failedNotifications}</b>`,
        `🎫 Open Tickets: <b>${h.queues.openTickets}</b>`,
      ].join("\n");
      const kb = new InlineKeyboard()
        .text("🔄 Refresh Health", "admin_health")
        .text("⬅️ Admin Panel", "admin_panel");
      await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: kb }).catch(() =>
        ctx.reply(text, { parse_mode: "HTML", reply_markup: kb })
      );
      return;
    }

    // ========== Retry Failed Notifications ==========
    if (data === "admin_retry_notifs") {
      if (!hasAdminPermission(env, adminIds, user.id, "health")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const res = await processPendingNotifications(env, 15);
      await safeAnswerCallbackQuery(ctx, {
        text: `Retried ${res.attempted}: ${res.sent} sent, ${res.failed} failed, ${res.blocked} blocked.`,
        show_alert: true,
      });
      await renderAdminPanel(ctx, user.id, true, adminIds);
      return;
    }

    // ========== Durable Broadcast System 2.0 ==========
    if (data === "admin_broadcast" || data === "bcast:list") {
      if (!hasAdminPermission(env, adminIds, user.id, "broadcast")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      await renderBroadcastHub(ctx, true);
      return;
    }

    if (data.startsWith("bcast:")) {
      if (!hasAdminPermission(env, adminIds, user.id, "broadcast")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const [, act, arg = ""] = data.split(":");
      if (act === "new") {
        const kb = new InlineKeyboard()
          .text("📢 Promotional (Opt-In Only)", "bcast:cat:PROMOTIONAL")
          .row()
          .text("🔔 Service Notice (All Active)", "bcast:cat:SERVICE")
          .row()
          .text("⚽ Sports Update (Sports Opt-In)", "bcast:cat:SPORTS")
          .row()
          .text("❌ Cancel", "admin_broadcast");
        await ctx.editMessageText("📢 <b>NEW DURABLE BROADCAST</b>\n\nSelect broadcast category:", {
          parse_mode: "HTML",
          reply_markup: kb,
        }).catch(() =>
          ctx.reply("📢 <b>NEW DURABLE BROADCAST</b>\n\nSelect broadcast category:", {
            parse_mode: "HTML",
            reply_markup: kb,
          })
        );
        return;
      }
      if (act === "cat") {
        const category = (["PROMOTIONAL", "SERVICE", "SPORTS"].includes(arg) ? arg : "PROMOTIONAL") as BroadcastCategory;
        const draft: BroadcastDraft = {
          draftId: createDraftId(),
          category,
          title: "",
          content: "",
          createdAt: Date.now(),
        };
        await db.setUserState(env.DB, user.id, "bcast_title", draft);
        await ctx.reply(`📢 <b>${category} BROADCAST — STEP 1/2</b>\n\nEnter a short <b>Title</b>:`, {
          parse_mode: "HTML",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }
      if (act === "start") {
        const state = await db.getUserState(env.DB, user.id);
        const draft = state?.data as Partial<BroadcastDraft> | undefined;
        if (!state || state.state !== "bcast_preview" || !draft?.draftId || draft.draftId !== arg) {
          await ctx.reply("⚠️ Broadcast draft expired or already queued.");
          return;
        }
        const claimed = await db.claimUserStateTransition(env.DB, user.id, "bcast_preview", "bcast_queueing");
        if (!claimed) {
          await ctx.reply("⚠️ Broadcast is already being queued.");
          return;
        }
        const msgHtml = formatBroadcastMessageHtml(draft.title || "", draft.content || "", draft.category || "PROMOTIONAL");
        const created = await db.createBroadcastJob(env.DB, {
          title: draft.title || "Broadcast",
          messageHtml: msgHtml,
          category: draft.category || "PROMOTIONAL",
          createdBy: user.id,
        });
        await db.clearUserState(env.DB, user.id);
        if (created.jobId > 0 && created.totalRecipients > 0) {
          await processPendingBroadcastChunks(env, { jobId: created.jobId, maxDeliveries: 15 });
        }
        const job = await db.getBroadcastJob(env.DB, created.jobId);
        if (job) {
          await ctx.editMessageText(renderBroadcastStatusHtml(job), {
            parse_mode: "HTML",
            reply_markup: buildBroadcastStatusKeyboard(job),
          }).catch(() =>
            ctx.reply(renderBroadcastStatusHtml(job), {
              parse_mode: "HTML",
              reply_markup: buildBroadcastStatusKeyboard(job),
            })
          );
        }
        return;
      }
      if (act === "status" || act === "pause" || act === "resume" || act === "cancel" || act === "tick") {
        const jobId = Number.parseInt(arg, 10);
        if (act === "pause") await db.updateBroadcastJobStatus(env.DB, jobId, "PAUSED");
        if (act === "resume") await db.updateBroadcastJobStatus(env.DB, jobId, "QUEUED");
        if (act === "cancel") await db.updateBroadcastJobStatus(env.DB, jobId, "CANCELLED");
        if (act === "tick") await processPendingBroadcastChunks(env, { jobId, maxDeliveries: 20 });
        const job = await db.getBroadcastJob(env.DB, jobId);
        if (!job) {
          await ctx.reply("⚠️ Broadcast job not found.");
          return;
        }
        await ctx.editMessageText(renderBroadcastStatusHtml(job), {
          parse_mode: "HTML",
          reply_markup: buildBroadcastStatusKeyboard(job),
        }).catch(() =>
          ctx.reply(renderBroadcastStatusHtml(job), {
            parse_mode: "HTML",
            reply_markup: buildBroadcastStatusKeyboard(job),
          })
        );
        return;
      }
      return;
    }

    if (data === "admin_clean_logs") {
      if (!hasAdminPermission(env, adminIds, user.id, "cleanup")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      await ctx.reply("⏳ Cleaning up Cloudflare R2 logs older than 30 days...");
      const result = await cleanupOldR2Logs(env, 30);
      const kb = new InlineKeyboard()
        .text("🔄 Run Again", "admin_clean_logs")
        .row()
        .text("⬅️ Back to Admin Panel", "admin_panel");

      const report = [
        "🧹 *CLOUDFLARE R2 LOG RETENTION CLEANUP*",
        "━━━━━━━━━━━━━━━━━━━━━━━━━",
        `*Status:* ${result.success ? "✅ Success" : "⚠️ Notice"}`,
        `*Retention Period:* > ${result.retentionDays} Days`,
        `*Cutoff Date:* \`${result.cutoffDate.split("T")[0]}\``,
        `*Logs Scanned:* ${result.totalScanned}`,
        `*Logs Deleted:* ${result.totalDeleted}`,
        `*Storage Freed:* ${(result.bytesFreed / 1024).toFixed(2)} KB`,
        `*Duration:* ${result.durationMs} ms`,
        "━━━━━━━━━━━━━━━━━━━━━━━━━",
        result.errors.length > 0
          ? `⚠️ *Details:* ${result.errors[0]}`
          : "💾 R2 storage optimized & old logs removed successfully!",
      ].join("\n");

      await ctx.reply(report, {
        parse_mode: "Markdown",
        reply_markup: kb,
      });
      return;
    }

    if (data === "admin_stats") {
      if (!hasAdminPermission(env, adminIds, user.id, "stats")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const stats = await db.getStats(env.DB);
      const text = formatAdminStats(stats);
      const kb = new InlineKeyboard()
        .text("🔄 Refresh (නැවත පූරණය)", "admin_stats")
        .row()
        .text("⬅️ Back to Admin Panel", "admin_panel");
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

    if (data === "admin_pend_deposits") {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const { results } = await db.getPendingDeposits(env.DB);
      if (!results.length) {
        await ctx.reply("✅ No pending deposits at the moment.");
        return;
      }
      for (const row of results) {
        const kb = new InlineKeyboard()
          .text("✅ Approve", `dep:approve:${row.id}`)
          .text("❌ Reject", `dep:reject:${row.id}`);
        const r2Info = row.r2_url ? `\n☁️ R2 Backup: [View Link](${row.r2_url})` : "";
        await ctx.reply(
          `💰 *Deposit #${row.id}*\n` +
          `User: ${escapeMarkdown(row.username || "N/A")} (${row.user_id})\n` +
          `Method: *${escapeMarkdown(row.payment_method || "BANK")}*\n` +
          `Player ID: \`${escapeCode(row.player_id)}\`\n` +
          `Amount: LKR ${Number(row.amount).toLocaleString()}\n` +
          `Date: ${row.created_at}${r2Info}`,
          { reply_markup: kb, parse_mode: "Markdown" }
        );
      }
      return;
    }

    if (data === "admin_pend_withdraws") {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const { results } = await db.getPendingWithdrawals(env.DB);
      if (!results.length) {
        await ctx.reply("✅ No pending withdrawals at the moment.");
        return;
      }
      for (const row of results) {
        const kb = new InlineKeyboard()
          .text("✅ Approve", `wd:approve:${row.id}`)
          .text("❌ Reject", `wd:reject:${row.id}`);
        await ctx.reply(
          `💸 *Withdrawal #${row.id}*\n` +
          `User: ${escapeMarkdown(row.username || "N/A")} (${row.user_id})\n` +
          `Method: *${escapeMarkdown(row.payment_method || "BANK")}*\n` +
          `Destination: \`${escapeCode(row.destination_account || "N/A")}\`\n` +
          `Player ID: \`${escapeCode(row.player_id)}\`\n` +
          `Amount: LKR ${Number(row.amount).toLocaleString()}\n` +
          `Date: ${row.created_at}`,
          { reply_markup: kb, parse_mode: "Markdown" }
        );
      }
      return;
    }

    if (data === "admin_channel_post") {
      if (!hasAdminPermission(env, adminIds, user.id, "channel_post")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const channelTarget = resolvePublicChannelTarget(env, true);
      if (!channelTarget || (!channelTarget.startsWith("@") && !channelTarget.startsWith("-100"))) {
        await ctx.reply("⚠️ Public Official Channel target is not configured or conflicts with ADMIN_CHANNEL_ID. Check CHANNEL_USERNAME / TIPS_CHANNEL_ID.");
        return;
      }
      await db.setUserState(env.DB, user.id, "channel_post_select", { createdAt: Date.now() });
      await ctx.reply(
        "📣 <b>FAST X CASH · PUBLIC CHANNEL PUBLISHER</b>\n\nSelect an announcement template below:",
        {
          parse_mode: "HTML",
          reply_markup: buildTemplateSelectKeyboard(),
        }
      );
      return;
    }

    if (data.startsWith("chpost:")) {
      if (!hasAdminPermission(env, adminIds, user.id, "channel_post")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const [, action, arg = ""] = data.split(":");
      const currentState = await db.getUserState(env.DB, user.id);

      if (action === "can") {
        await db.clearUserState(env.DB, user.id);
        try {
          await ctx.editMessageText("❌ Channel post draft cancelled.", {
            reply_markup: new InlineKeyboard().text("⬅️ Back to Admin Panel", "admin_panel"),
          });
        } catch {
          await ctx.reply("❌ Channel post draft cancelled.", {
            reply_markup: new InlineKeyboard().text("⬅️ Back to Admin Panel", "admin_panel"),
          });
        }
        return;
      }

      if (action === "tpl") {
        if (!isValidAnnouncementType(arg)) {
          await ctx.reply("⚠️ Unknown announcement template. Please start again.");
          return;
        }
        const meta = ANNOUNCEMENT_TEMPLATES[arg];
        const prevDraft = currentState?.data as Partial<ChannelPostDraft> | undefined;
        const hasPreservedContent =
          currentState?.state === "channel_post_select" &&
          prevDraft?.draftId &&
          !isDraftExpired(prevDraft) &&
          typeof prevDraft.content === "string" &&
          prevDraft.content.trim().length > 0;

        const nextDraft: ChannelPostDraft = {
          draftId: hasPreservedContent && prevDraft?.draftId ? prevDraft.draftId : createDraftId(),
          templateType: arg,
          title: hasPreservedContent && typeof prevDraft?.title === "string" ? prevDraft.title : "",
          content: hasPreservedContent && typeof prevDraft?.content === "string" ? prevDraft.content : "",
          createdAt: Date.now(),
          editingField: null,
        };

        if (hasPreservedContent && (!meta.requiresTitle || nextDraft.title.trim().length > 0)) {
          const preview = buildPreviewMessageHtml(nextDraft);
          if (preview.valid && preview.previewHtml) {
            await db.setUserState(env.DB, user.id, "channel_post_preview", nextDraft);
            await ctx.reply(preview.previewHtml, {
              parse_mode: "HTML",
              link_preview_options: { is_disabled: true },
              reply_markup: buildPreviewKeyboard(nextDraft),
            });
            return;
          }
        }

        if (meta.requiresTitle) {
          await db.setUserState(env.DB, user.id, "channel_post_title", nextDraft);
          await ctx.reply(
            `${meta.emoji} <b>${escapeHtml(meta.headerLabel)}</b>\n\nStep 1/2: Enter the announcement <b>Title</b> (max 200 characters).`,
            { parse_mode: "HTML", reply_markup: cancelKeyboard(lang) }
          );
        } else {
          await db.setUserState(env.DB, user.id, "channel_post_body", nextDraft);
          await ctx.reply(
            `${meta.emoji} <b>${escapeHtml(meta.headerLabel)}</b>\n\nEnter your free-form announcement content. You will see a preview before publishing.`,
            { parse_mode: "HTML", reply_markup: cancelKeyboard(lang) }
          );
        }
        return;
      }

      if (action === "tplm") {
        const draft = currentState?.data as Partial<ChannelPostDraft> | undefined;
        if (!currentState || currentState.state !== "channel_post_preview" || !draft?.draftId || draft.draftId !== arg || isDraftExpired(draft)) {
          await db.clearUserState(env.DB, user.id);
          await ctx.reply("⚠️ This channel post session has expired or is no longer active. Please start a new post from the Admin Panel.");
          return;
        }
        await db.setUserState(env.DB, user.id, "channel_post_select", { ...draft, createdAt: Date.now() });
        await ctx.reply("🔄 Select a new template for your draft:", {
          reply_markup: buildTemplateSelectKeyboard(),
        });
        return;
      }

      if (action === "editt" || action === "editc") {
        const draft = currentState?.data as Partial<ChannelPostDraft> | undefined;
        if (!currentState || currentState.state !== "channel_post_preview" || !draft?.draftId || draft.draftId !== arg || isDraftExpired(draft)) {
          await db.clearUserState(env.DB, user.id);
          await ctx.reply("⚠️ This channel post session has expired or is no longer active. Please start a new post from the Admin Panel.");
          return;
        }
        const editingField = action === "editt" ? "title" : "content";
        const nextState = action === "editt" ? "channel_post_title" : "channel_post_body";
        await db.setUserState(env.DB, user.id, nextState, {
          ...draft,
          createdAt: Date.now(),
          editingField,
        });
        await ctx.reply(
          action === "editt"
            ? "✏️ Enter the updated <b>Title</b>:"
            : "✏️ Enter the updated <b>Content</b>:",
          { parse_mode: "HTML", reply_markup: cancelKeyboard(lang) }
        );
        return;
      }

      if (action === "pub") {
        const draft = currentState?.data as Partial<ChannelPostDraft> | undefined;
        if (
          !currentState ||
          currentState.state !== "channel_post_preview" ||
          !draft?.draftId ||
          draft.draftId !== arg ||
          !isValidAnnouncementType(draft.templateType)
        ) {
          await ctx.reply("⚠️ This publication request is stale or already processed.");
          return;
        }
        if (isDraftExpired(draft)) {
          await db.clearUserState(env.DB, user.id);
          await ctx.reply("⚠️ This draft expired after 30 minutes. Please create a fresh post.");
          return;
        }

        const channelTarget = resolvePublicChannelTarget(env, true);
        if (!channelTarget || (!channelTarget.startsWith("@") && !channelTarget.startsWith("-100"))) {
          await ctx.reply("⚠️ Public Official Channel target is not configured or conflicts with ADMIN_CHANNEL_ID.");
          return;
        }

        const rendered = buildPreviewMessageHtml(draft as ChannelPostDraft);
        if (!rendered.valid || !rendered.publishHtml) {
          await ctx.reply(`⚠️ Cannot publish: ${rendered.error || "Invalid announcement."}`);
          return;
        }

        // Atomic lock prevents duplicate publication on double-clicks / concurrent callbacks
        const claimed = await db.claimUserStateTransition(
          env.DB,
          user.id,
          "channel_post_preview",
          "channel_post_publishing"
        );
        if (!claimed) {
          await ctx.reply("⚠️ Publication is already in progress or has already completed.");
          return;
        }

        try {
          const posted = await ctx.api.sendMessage(channelTarget, rendered.publishHtml, {
            parse_mode: "HTML",
            link_preview_options: { is_disabled: true },
          });
          await db.clearUserState(env.DB, user.id);

          const messageLink = buildPublicChannelMessageLink(env, posted.message_id);
          logEvent({
            event: "bot",
            message: "admin_channel_post_published",
            meta: {
              adminId: user.id,
              templateType: draft.templateType,
              messageId: posted.message_id,
              visibleLength: rendered.visibleLength ?? 0,
              hasPublicLink: Boolean(messageLink),
            },
          });

          const confirmLines = [
            "✅ <b>Published to Public Channel</b>",
            "",
            `📋 Template: <b>${escapeHtml(ANNOUNCEMENT_TEMPLATES[draft.templateType].headerLabel)}</b>`,
            `🆔 Message ID: <code>${posted.message_id}</code>`,
          ];
          if (messageLink) {
            confirmLines.push(`🔗 Link: <a href="${escapeHtml(messageLink)}">View Published Post</a>`);
          }

          const confirmKb = new InlineKeyboard();
          if (messageLink) {
            confirmKb.url("🔗 Open Channel Post", messageLink).row();
          }
          confirmKb.text("⬅️ Back to Admin Panel", "admin_panel");

          try {
            await ctx.editMessageText(confirmLines.join("\n"), {
              parse_mode: "HTML",
              link_preview_options: { is_disabled: true },
              reply_markup: confirmKb,
            });
          } catch {
            await ctx.reply(confirmLines.join("\n"), {
              parse_mode: "HTML",
              link_preview_options: { is_disabled: true },
              reply_markup: confirmKb,
            });
          }
        } catch (err: any) {
          // Restore preview state so admin can retry or cancel safely
          await db.setUserState(env.DB, user.id, "channel_post_preview", draft).catch(() => {});
          logEvent({
            event: "error",
            level: "error",
            message: "admin_channel_post_failed",
            error: err instanceof Error ? err.message : String(err?.description || err || "Telegram API error"),
            meta: { adminId: user.id, templateType: draft.templateType },
          });
          await ctx.reply(
            "❌ Failed to publish to the public channel. Your draft has been preserved so you can retry or cancel.",
            { reply_markup: buildPreviewKeyboard(draft as ChannelPostDraft) }
          );
        }
        return;
      }
      return;
    }

    if (data === "admin_tips_status") {
      if (!hasAdminPermission(env, adminIds, user.id, "health")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const kb = new InlineKeyboard()
        .text("🔄 Refresh", "admin_tips_status")
        .row()
        .text("⬅️ Back to Admin Panel", "admin_panel");
      try {
        const latest = await db.getLatestTipPost(env.DB);
        const error = latest.error || "None";
        const displayStatus = latest.market === "fallback" ? "POSTED (FALLBACK UPDATE)" : latest.status;
        const result =
          `🧾 FREE TIPS STATUS\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `Status: ${displayStatus}\n` +
          `Slot: ${latest.slot_time} (Sri Lanka)\n` +
          `Scheduled key: ${latest.scheduled_key}\n` +
          `Attempts: ${latest.attempt_count}\n` +
          `Lease expires: ${latest.lease_expires_at || "—"}\n` +
          `Last updated: ${latest.updated_at}\n` +
          `Message ID: ${latest.message_id ?? "—"}\n` +
          `Selection: ${latest.selection || "—"}\n` +
          `Last failure reason: ${error}` +
          (latest.status === "PROCESSING" ? "\n\nℹ️ The scheduler is still processing this slot. If the lease expires, the next scheduled run can retry it." : "");
        try {
          await ctx.editMessageText(result, { reply_markup: kb });
        } catch (editError: any) {
          if (String(editError?.description || editError?.message || "").includes("message is not modified")) {
            await ctx.answerCallbackQuery({ text: "Free Tips status is already up to date." });
          } else {
            throw editError;
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await ctx.reply(`🧾 FREE TIPS STATUS\n\n⚠️ ${message}`, { reply_markup: kb });
      }
      return;
    }

    // ========== Approve / Reject Deposit with Reason & Retryable Multi-Language Notification ==========
    if (data.startsWith("dep:")) {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const [, action, idStr, reasonCode = ""] = data.split(":");
      const id = parseInt(idStr, 10);
      if (action === "rejask") {
        const kb = new InlineKeyboard()
          .text("Invalid Receipt", `dep:reject:${id}:invalid_receipt`)
          .text("Amount Mismatch", `dep:reject:${id}:amount_mismatch`)
          .row()
          .text("Duplicate Slip", `dep:reject:${id}:duplicate`)
          .text("Other / General", `dep:reject:${id}:general`)
          .row()
          .text("⬅️ Cancel", "admin_tx:DEP:PENDING:0");
        await ctx.reply(`❌ Select rejection reason for <b>Deposit #${id}</b>:`, {
          parse_mode: "HTML",
          reply_markup: kb,
        });
        return;
      }
      const reasonMap: Record<string, string> = {
        invalid_receipt: "Invalid or unreadable receipt",
        amount_mismatch: "Submitted amount does not match receipt",
        duplicate: "Duplicate receipt submission",
        general: "Verification requirements not met",
      };
      const rejectionReason = reasonCode ? reasonMap[reasonCode] || reasonCode : null;
      const deposit = await db.getDepositById(env.DB, id);
      if (!deposit) {
        await safeAnswerCallbackQuery(ctx, { text: "Deposit record not found.", show_alert: true });
        return;
      }
      if (deposit.status !== "PENDING") {
        await safeAnswerCallbackQuery(ctx, {
          text: `⚠️ මෙම තැන්පතු ඉල්ලීම දැනටමත් ${deposit.status} කර ඇත! (Already processed)`,
          show_alert: true,
        });
        try {
          const originalText = ctx.callbackQuery.message?.text || ctx.callbackQuery.message?.caption || "";
          const note = `\n\n━━━━━━━━━━━━━━\n⚠️ ALREADY PROCESSED (${deposit.status})`;
          if (ctx.callbackQuery.message?.photo) {
            await ctx.editMessageCaption({ caption: `${originalText}${note}` });
          } else {
            await ctx.editMessageText(`${originalText}${note}`);
          }
        } catch {}
        return;
      }

      const status = action === "approve" ? "APPROVED" : "REJECTED";
      const updated = await db.updateDepositStatus(env.DB, id, status, user.id, rejectionReason);
      if (!updated) {
        await safeAnswerCallbackQuery(ctx, {
          text: "⚠️ මෙම තැන්පතු ඉල්ලීම දැනටමත් වෙනත් Admin කෙනෙකු විසින් සකසා ඇත! (Already processed)",
          show_alert: true,
        });
        try {
          const originalText = ctx.callbackQuery.message?.text || ctx.callbackQuery.message?.caption || "";
          const note = `\n\n━━━━━━━━━━━━━━\n⚠️ ALREADY PROCESSED BY ANOTHER ADMIN`;
          if (ctx.callbackQuery.message?.photo) {
            await ctx.editMessageCaption({ caption: `${originalText}${note}` });
          } else {
            await ctx.editMessageText(`${originalText}${note}`);
          }
        } catch {}
        return;
      }
      if (status === "REJECTED" && rejectionReason) {
        await db.setTransactionRejectionReason(env.DB, "DEPOSIT", id, rejectionReason);
      }

      const actionText = status === "APPROVED" ? "✅ APPROVED" : "❌ REJECTED";
      const adminSign = `@${escapeMarkdown(user.username || user.first_name || String(user.id))}`;
      const originalText = ctx.callbackQuery.message?.text || ctx.callbackQuery.message?.caption || "";
      const updatedText = `${originalText}\n\n━━━━━━━━━━━━━━\n${actionText} by ${adminSign}`;

      // Audit log deposit approval or rejection to Cloudflare R2
      logTransactionAudit(
        env,
        {
          category: "DEPOSIT",
          action: status as "APPROVED" | "REJECTED",
          transactionId: id,
          userId: deposit.user_id,
          username: deposit.username,
          playerId: deposit.player_id,
          amount: Number(deposit.amount),
          method: deposit.payment_method,
          status,
          performedBy: {
            adminId: user.id,
            adminUsername: user.username || user.first_name || String(user.id),
          },
          details: {
            previousStatus: deposit.status,
            r2Url: deposit.r2_url,
          },
        },
        ctx.waitUntil
      );

      // 🛡️ Permanent admin audit trail (durable, never auto-deleted unlike the 30-day R2 logs)
      ctx.waitUntil(
        db.logAdminAction(
          env.DB,
          user.id,
          user.username || user.first_name || String(user.id),
          `DEPOSIT_${status}`,
          "DEPOSIT",
          id,
          deposit.user_id,
          Number(deposit.amount),
          { playerId: deposit.player_id, method: deposit.payment_method }
        )
      );

      try {
        if (ctx.callbackQuery.message?.photo) {
          await ctx.editMessageCaption({ caption: updatedText });
        } else {
          await ctx.editMessageText(updatedText);
        }
      } catch (e) {
        console.error("Failed to edit admin message:", e);
      }

      // 🔔 Direct Multi-Language Notification to User (respects notify_transactions preference)
      const depUserSafety = await db.getSafetyPreferences(env.DB, deposit.user_id).catch(() => null);
      if (Number(depUserSafety?.notify_transactions ?? 1) === 1) {
        try {
          const targetUser = await db.getUser(env.DB, deposit.user_id);
          const userLang = (targetUser?.language as Language) || "si";
          const userDict = t(userLang);
          const colomboDate = new Date().toLocaleString("si-LK", { timeZone: "Asia/Colombo" });

          const safePlayerId = escapeCode(deposit.player_id);
          const userMsg =
            status === "APPROVED"
              ? userDict.notifyDepApproved(Number(deposit.amount), safePlayerId, deposit.id, colomboDate)
              : `${userDict.notifyDepRejected(Number(deposit.amount), safePlayerId, deposit.id, colomboDate)}${rejectionReason ? `\n\n📝 *Reason:* ${escapeMarkdown(rejectionReason)}` : ""}`;

          await ctx.api.sendMessage(deposit.user_id, userMsg, { parse_mode: "Markdown" });
        } catch (notifErr: any) {
          console.error(`Failed to send notification to user ${deposit.user_id}:`, notifErr);
          await db.enqueueNotificationDelivery(env.DB, {
            userId: deposit.user_id,
            category: "TRANSACTION",
            referenceType: "DEPOSIT",
            referenceId: deposit.id,
            payloadHtml: `💳 <b>Deposit #${deposit.id} ${status}</b> — LKR ${Number(deposit.amount).toLocaleString()}${rejectionReason ? `\nReason: ${escapeHtml(rejectionReason)}` : ""}`,
            lastError: notifErr?.description || notifErr?.message || "sendMessage_failed",
          });
        }
      }

      await safeAnswerCallbackQuery(ctx, { text: `Deposit #${id} ${status}` });
      return;
    }

    // ========== Approve / Reject Withdrawal with Reason & Retryable Multi-Language Notification ==========
    if (data.startsWith("wd:")) {
      if (!hasAdminPermission(env, adminIds, user.id, "transactions")) {
        await safeAnswerCallbackQuery(ctx, { text: "Admin access required", show_alert: true });
        return;
      }
      const [, action, idStr, reasonCode = ""] = data.split(":");
      const id = parseInt(idStr, 10);
      if (action === "rejask") {
        const kb = new InlineKeyboard()
          .text("Invalid Code", `wd:reject:${id}:invalid_code`)
          .text("Invalid Account", `wd:reject:${id}:invalid_account`)
          .row()
          .text("Amount Mismatch", `wd:reject:${id}:amount_mismatch`)
          .text("Other / General", `wd:reject:${id}:general`)
          .row()
          .text("⬅️ Cancel", "admin_tx:WD:PENDING:0");
        await ctx.reply(`❌ Select rejection reason for <b>Withdrawal #${id}</b>:`, {
          parse_mode: "HTML",
          reply_markup: kb,
        });
        return;
      }
      const reasonMap: Record<string, string> = {
        invalid_code: "Invalid or expired withdrawal code",
        invalid_account: "Destination bank/wallet details could not be verified",
        amount_mismatch: "Withdrawal amount could not be matched",
        general: "Verification requirements not met",
      };
      const rejectionReason = reasonCode ? reasonMap[reasonCode] || reasonCode : null;
      const withdrawal = await db.getWithdrawalById(env.DB, id);
      if (!withdrawal) {
        await safeAnswerCallbackQuery(ctx, { text: "Withdrawal record not found.", show_alert: true });
        return;
      }
      if (withdrawal.status !== "PENDING") {
        await safeAnswerCallbackQuery(ctx, {
          text: `⚠️ මෙම මුදල් ලබාගැනීමේ ඉල්ලීම දැනටමත් ${withdrawal.status} කර ඇත! (Already processed)`,
          show_alert: true,
        });
        try {
          const originalText = ctx.callbackQuery.message?.text || ctx.callbackQuery.message?.caption || "";
          const note = `\n\n━━━━━━━━━━━━━━\n⚠️ ALREADY PROCESSED (${withdrawal.status})`;
          await ctx.editMessageText(`${originalText}${note}`);
        } catch {}
        return;
      }

      const status = action === "approve" ? "APPROVED" : "REJECTED";
      const updated = await db.updateWithdrawalStatus(env.DB, id, status, user.id, rejectionReason);
      if (!updated) {
        await safeAnswerCallbackQuery(ctx, {
          text: "⚠️ මෙම මුදල් ලබාගැනීමේ ඉල්ලීම දැනටමත් වෙනත් Admin කෙනෙකු විසින් සකසා ඇත! (Already processed)",
          show_alert: true,
        });
        try {
          const originalText = ctx.callbackQuery.message?.text || ctx.callbackQuery.message?.caption || "";
          const note = `\n\n━━━━━━━━━━━━━━\n⚠️ ALREADY PROCESSED BY ANOTHER ADMIN`;
          await ctx.editMessageText(`${originalText}${note}`);
        } catch {}
        return;
      }
      if (status === "REJECTED" && rejectionReason) {
        await db.setTransactionRejectionReason(env.DB, "WITHDRAWAL", id, rejectionReason);
      }

      const actionText = status === "APPROVED" ? "✅ APPROVED" : "❌ REJECTED";
      const adminSign = `@${escapeMarkdown(user.username || user.first_name || String(user.id))}`;
      const originalText = ctx.callbackQuery.message?.text || ctx.callbackQuery.message?.caption || "";
      const updatedText = `${originalText}\n\n━━━━━━━━━━━━━━\n${actionText} by ${adminSign}`;

      // Audit log withdrawal approval or rejection to Cloudflare R2
      logTransactionAudit(
        env,
        {
          category: "WITHDRAWAL",
          action: status as "APPROVED" | "REJECTED",
          transactionId: id,
          userId: withdrawal.user_id,
          username: withdrawal.username,
          playerId: withdrawal.player_id,
          amount: Number(withdrawal.amount),
          method: withdrawal.payment_method,
          status,
          performedBy: {
            adminId: user.id,
            adminUsername: user.username || user.first_name || String(user.id),
          },
          details: {
            previousStatus: withdrawal.status,
            destinationAccount: withdrawal.destination_account,
          },
        },
        ctx.waitUntil
      );

      // 🛡️ Permanent admin audit trail (durable, never auto-deleted unlike the 30-day R2 logs)
      ctx.waitUntil(
        db.logAdminAction(
          env.DB,
          user.id,
          user.username || user.first_name || String(user.id),
          `WITHDRAWAL_${status}`,
          "WITHDRAWAL",
          id,
          withdrawal.user_id,
          Number(withdrawal.amount),
          { playerId: withdrawal.player_id, method: withdrawal.payment_method }
        )
      );

      try {
        await ctx.editMessageText(updatedText);
      } catch (e) {
        console.error("Failed to edit admin message:", e);
      }

      // 🔔 Direct Multi-Language Notification to User (respects notify_transactions preference)
      const wdUserSafety = await db.getSafetyPreferences(env.DB, withdrawal.user_id).catch(() => null);
      if (Number(wdUserSafety?.notify_transactions ?? 1) === 1) {
        try {
          const targetUser = await db.getUser(env.DB, withdrawal.user_id);
          const userLang = (targetUser?.language as Language) || "si";
          const userDict = t(userLang);
          const colomboDate = new Date().toLocaleString("si-LK", { timeZone: "Asia/Colombo" });

          const safePlayerId = escapeCode(withdrawal.player_id);
          const userMsg =
            status === "APPROVED"
              ? userDict.notifyWdApproved(Number(withdrawal.amount), safePlayerId, withdrawal.id, colomboDate)
              : `${userDict.notifyWdRejected(Number(withdrawal.amount), safePlayerId, withdrawal.id, colomboDate)}${rejectionReason ? `\n\n📝 *Reason:* ${escapeMarkdown(rejectionReason)}` : ""}`;

          await ctx.api.sendMessage(withdrawal.user_id, userMsg, { parse_mode: "Markdown" });
        } catch (notifErr: any) {
          console.error(`Failed to send notification to user ${withdrawal.user_id}:`, notifErr);
          await db.enqueueNotificationDelivery(env.DB, {
            userId: withdrawal.user_id,
            category: "TRANSACTION",
            referenceType: "WITHDRAWAL",
            referenceId: withdrawal.id,
            payloadHtml: `💸 <b>Withdrawal #${withdrawal.id} ${status}</b> — LKR ${Number(withdrawal.amount).toLocaleString()}${rejectionReason ? `\nReason: ${escapeHtml(rejectionReason)}` : ""}`,
            lastError: notifErr?.description || notifErr?.message || "sendMessage_failed",
          });
        }
      }

      await safeAnswerCallbackQuery(ctx, { text: `Withdrawal #${id} ${status}` });
      return;
    }
  };
}
