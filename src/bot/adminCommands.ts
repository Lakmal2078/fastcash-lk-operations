import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { cleanupOldR2Logs } from "../logCleanup";
import type { SystemStats } from "../types";
import { escapeMarkdown } from "../utils";
import { hasAdminPermission, resolveAdminRole } from "./accessControl";
import { BotRuntime, getUserLang, MyContext } from "./context";
import { renderReferralDashboard } from "./referrals";

export function formatAdminStats(stats: SystemStats): string {
  const netApprovedVolume = stats.approvedDepositsVolume - stats.approvedWithdrawalsVolume;
  return (
    `📊 *XBET ADMIN ANALYTICS & REPORTS*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `👥 *පරිශීලක සංඛ්‍යාලේඛන (Users):*\n` +
    `• මුළු සාමාජිකයින් (Total Users): *${stats.totalUsers.toLocaleString()}*\n` +
    `• අද ලියාපදිංචි වූවන් (Today's New): *${stats.todayUsers.toLocaleString()}*\n\n` +
    `💰 *තැන්පතු වාර්තාව (Deposits):*\n` +
    `• අනුමත මුළු මුදල (Approved Volume): *LKR ${stats.approvedDepositsVolume.toLocaleString()}*\n` +
    `• අනුමත ගණන (Approved Count): *${stats.approvedDepositsCount.toLocaleString()}*\n` +
    `• අද අනුමත මුදල (Today's Volume): *LKR ${stats.todayDepositsVolume.toLocaleString()}*\n` +
    `• පොරොත්තු ඉල්ලීම් (Pending): *${stats.pendingDeposits.toLocaleString()}*\n` +
    `• ප්‍රතික්ෂේප වූ ගණන (Rejected): *${stats.rejectedDepositsCount.toLocaleString()}*\n\n` +
    `💸 *මුදල් ලබාගැනීම් (Withdrawals):*\n` +
    `• අනුමත මුළු මුදල (Approved Volume): *LKR ${stats.approvedWithdrawalsVolume.toLocaleString()}*\n` +
    `• අනුමත ගණන (Approved Count): *${stats.approvedWithdrawalsCount.toLocaleString()}*\n` +
    `• අද ගෙවූ මුදල (Today's Volume): *LKR ${stats.todayWithdrawalsVolume.toLocaleString()}*\n` +
    `• පොරොත්තු ඉල්ලීම් (Pending): *${stats.pendingWithdrawals.toLocaleString()}*\n` +
    `• ප්‍රතික්ෂේප වූ ගණන (Rejected): *${stats.rejectedWithdrawalsCount.toLocaleString()}*\n\n` +
    `📈 *ශුද්ධ ලැබීම (Net Cash Flow):*\n` +
    `• *LKR ${netApprovedVolume >= 0 ? "+" : ""}${netApprovedVolume.toLocaleString()}*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `_📅 උත්පාදනය කළ වේලාව: ${new Date().toLocaleString("si-LK", { timeZone: "Asia/Colombo" })}_`
  );
}

export async function renderAdminPanel(ctx: MyContext, userId: number, isEdit = false, adminIds?: Set<number>) {
  const env = ctx.env;
  const effectiveAdmins = adminIds ?? new Set<number>([userId]);
  const role = resolveAdminRole(env, effectiveAdmins, userId) || "super_admin";

  const [stats, queues] = await Promise.all([
    db.getStats(env.DB).catch(() => null),
    db.getOperationalQueueCounts(env.DB).catch(() => ({
      openTickets: 0,
      failedNotifications: 0,
      pendingBroadcastJobs: 0,
    })),
  ]);

  const pendDep = stats?.pendingDeposits ?? 0;
  const pendWd = stats?.pendingWithdrawals ?? 0;

  const text = [
    "🧑‍💼 <b>FAST X CASH — ADMIN CONTROL CENTRE</b>",
    `<i>Role: ${role.toUpperCase()} · Status: Online</i>`,
    "━━━━━━━━━━━━━━━━━━",
    `💰 Pending Deposits: <b>${pendDep}</b>`,
    `💸 Pending Withdrawals: <b>${pendWd}</b>`,
    `🎫 Open Tickets: <b>${queues.openTickets}</b>`,
    `📢 Queued Broadcasts: <b>${queues.pendingBroadcastJobs}</b>`,
    `⚠️ Delivery Failures: <b>${queues.failedNotifications}</b>`,
  ].join("\n");

  const kb = new InlineKeyboard();
  if (hasAdminPermission(env, effectiveAdmins, userId, "transactions")) {
    kb.text(`💰 Deposits (${pendDep})`, "admin_tx:DEP:PENDING:0")
      .text(`💸 Withdrawals (${pendWd})`, "admin_tx:WD:PENDING:0")
      .row()
      .text("🔎 Search Transactions", "admin_tx_search")
      .row();
  }
  if (hasAdminPermission(env, effectiveAdmins, userId, "tickets")) {
    kb.text(`🎫 Support Tickets (${queues.openTickets})`, "admin_tickets").row();
  }
  if (hasAdminPermission(env, effectiveAdmins, userId, "broadcast")) {
    kb.text(`📢 Durable Broadcast (${queues.pendingBroadcastJobs})`, "admin_broadcast")
      .text("📣 Official Channel", "admin_channel_post")
      .row();
  }
  if (hasAdminPermission(env, effectiveAdmins, userId, "stats")) {
    kb.text("📊 Analytics & Stats", "admin_stats")
      .text("🧾 Free Tips Status", "admin_tips_status")
      .row();
  }
  if (hasAdminPermission(env, effectiveAdmins, userId, "health")) {
    kb.text("🩺 System Health", "admin_health")
      .text(`🔁 Retry Failed (${queues.failedNotifications})`, "admin_retry_notifs")
      .row();
  }
  if (hasAdminPermission(env, effectiveAdmins, userId, "cleanup")) {
    kb.text("🧹 Cleanup R2 Logs (>30d)", "admin_clean_logs").row();
  }
  kb.text("⬅️ Main Menu", "back");

  if (isEdit) {
    await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: kb }).catch(() =>
      ctx.reply(text, { parse_mode: "HTML", reply_markup: kb })
    );
  } else {
    await ctx.reply(text, { parse_mode: "HTML", reply_markup: kb });
  }
}

export function registerAdminCommands(runtime: BotRuntime) {
  const { bot, env, adminIds, mainMenu } = runtime;

  // ========== /admin and /panel commands ==========
  bot.command(["admin", "panel"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    if (!hasAdminPermission(env, adminIds, user.id, "panel")) {
      await ctx.reply("🔒 මෙම විධානය භාවිත කළ හැක්කේ Bot Admin වරුන්ට පමණි (Admin access required).", {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }
    await renderAdminPanel(ctx, user.id, false, adminIds);
  });

  // ========== /stats command (Admin Only) ==========
  bot.command("stats", async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    if (!hasAdminPermission(env, adminIds, user.id, "stats")) {
      await ctx.reply("🔒 මෙම විධානය භාවිත කළ හැක්කේ Bot Admin වරුන්ට පමණි (Admin access required).", {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }
    const stats = await db.getStats(env.DB);
    const text = formatAdminStats(stats);
    const kb = new InlineKeyboard()
      .text("🔄 Refresh Stats", "admin_stats")
      .text("🧑‍💼 Admin Panel", "admin_panel");
    await ctx.reply(text, {
      parse_mode: "Markdown",
      reply_markup: kb,
    });
  });

  // ========== /cleanuplogs command (Admin Only) ==========
  bot.command(["cleanuplogs", "cleanup"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    if (!hasAdminPermission(env, adminIds, user.id, "cleanup")) {
      await ctx.reply("🔒 මෙම විධානය භාවිත කළ හැක්කේ Bot Admin වරුන්ට පමණි (Admin access required).", {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }

    await ctx.reply("⏳ Cleaning up Cloudflare R2 audit & error logs older than 30 days...");
    const result = await cleanupOldR2Logs(env, 30);
    const kb = new InlineKeyboard()
      .text("🔄 Run Again", "admin_clean_logs")
      .text("🧑‍💼 Admin Panel", "admin_panel");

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
  });

  // ========== /auditlog command (Admin Only) — permanent admin action trail ==========
  bot.command(["auditlog", "auditlogs"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    const lang = await getUserLang(env.DB, user.id);
    if (!hasAdminPermission(env, adminIds, user.id, "audit")) {
      await ctx.reply("🔒 මෙම විධානය භාවිත කළ හැක්කේ Bot Admin වරුන්ට පමණි (Admin access required).", {
        reply_markup: mainMenu(user.id, lang),
      });
      return;
    }

    const actions = await db.getRecentAdminActions(env.DB, 15);
    if (actions.length === 0) {
      await ctx.reply("📋 Admin action log එකේ දැනට records නැහැ.");
      return;
    }

    const lines = actions.map((a) => {
      const amt = a.amount != null ? `LKR ${(a.amount / 100).toLocaleString()}` : "-";
      const icon = a.action.endsWith("APPROVED") ? "✅" : "❌";
      return (
        `${icon} *${escapeMarkdown(a.action)}* — ${a.target_type} #${a.target_id}\n` +
        `   👤 Admin: @${escapeMarkdown(a.admin_username || String(a.admin_id))} | 💰 ${amt}\n` +
        `   🕒 ${escapeMarkdown(a.created_at)}`
      );
    });

    const text = [`📋 *ADMIN AUDIT TRAIL* (Last ${actions.length})`, "━━━━━━━━━━━━━━━━━━━━━━━━━", ...lines].join(
      "\n"
    );

    await ctx.reply(text, { parse_mode: "Markdown" });
  });

  // ========== /id, /myid, /whoami command ==========
  bot.command(["id", "myid", "whoami"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    const lang = await getUserLang(env.DB, user.id);
    const text =
      `👤 *USER TELEGRAM INFO*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `• *ID:* \`${user.id}\`\n` +
      `• *Name:* ${escapeMarkdown(user.first_name || "User")}\n` +
      `• *Username:* ${user.username ? `@${escapeMarkdown(user.username)}` : "_None_"}\n` +
      `• *Language:* \`${lang.toUpperCase()}\`\n` +
      `• *Role:* ${resolveAdminRole(env, adminIds, user.id) ? "👑 Admin" : "👤 Member"}`;
    await ctx.reply(text, {
      parse_mode: "Markdown",
      reply_markup: mainMenu(user.id, lang),
    });
  });

  // ========== /myreferrals command (User Referral Dashboard) ==========
  bot.command(["myreferrals", "referrals"], async (ctx) => {
    const user = ctx.from;
    if (!user) return;
    await db.clearUserState(env.DB, user.id);
    await renderReferralDashboard(ctx, user.id, false);
  });
}
