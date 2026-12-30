import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { t, type Language } from "../i18n";
import { escapeHtml, formatSriLankaDateTime } from "../telegram/templates";
import { replyOrEdit, type BotRuntime, type MyContext } from "./context";
import { appendContactButtons, cancelKeyboard } from "./keyboards";

export type TicketCategory = "GENERAL" | "DEPOSIT" | "WITHDRAWAL" | "ACCOUNT" | "SAFETY";

export function ticketStatusBadge(status: string): string {
  switch (String(status || "OPEN").toUpperCase()) {
    case "PENDING":
      return "🔵 Answered";
    case "CLOSED":
      return "⚫ Closed";
    default:
      return "🟢 Open";
  }
}

export async function renderSupportHub(
  runtime: BotRuntime,
  ctx: MyContext,
  lang: Language,
  isEdit = false
): Promise<void> {
  const dict = t(lang);
  const title =
    lang === "en"
      ? "🎧 <b>HELP &amp; SUPPORT CENTRE</b>\n\nCreate a tracked two-way support ticket, reply to existing tickets, or browse quick answers."
      : lang === "ta"
      ? "🎧 <b>உதவி &amp; ஆதரவு மையம்</b>\n\nபுதிய support ticket உருவாக்கவும், பதிலளிக்கவும் அல்லது FAQ பார்க்கவும்."
      : "🎧 <b>උදව් සහ සහාය මධ්‍යස්ථානය (SUPPORT CENTRE)</b>\n\nනව support ticket එකක් ආරම්භ කරන්න, පවතින tickets පරීක්ෂා කරන්න, හෝ FAQ බලන්න.";

  const kb = new InlineKeyboard()
    .text(lang === "en" ? "🆕 New Support Ticket" : lang === "ta" ? "🆕 புதிய Ticket" : "🆕 නව Ticket එකක්", "ticket:new")
    .text(lang === "en" ? "📋 My Tickets" : lang === "ta" ? "📋 என் Tickets" : "📋 මගේ Tickets", "ticket:list")
    .row()
    .text("❓ FAQ & Quick Help", "faq_menu")
    .row();
  appendContactButtons(kb, lang, runtime.config, true);
  kb.row().text(dict.btnBack, "back");

  await replyOrEdit(ctx, title, { parse_mode: "HTML", reply_markup: kb, link_preview_options: { is_disabled: true } }, isEdit);
}

export async function renderTicketCategoryPicker(ctx: MyContext, lang: Language, isEdit = false): Promise<void> {
  const text =
    lang === "en"
      ? "🎫 <b>CREATE SUPPORT TICKET</b>\n\nStep 1/3: Choose a category for your request:"
      : lang === "ta"
      ? "🎫 <b>SUPPORT TICKET உருவாக்கு</b>\n\nபடி 1/3: வகையைத் தேர்ந்தெடுக்கவும்:"
      : "🎫 <b>නව SUPPORT TICKET එකක්</b>\n\nපියවර 1/3: ඔබගේ ගැටලුව අයත් කාණ්ඩය තෝරන්න:";

  const kb = new InlineKeyboard()
    .text("💰 Deposit Support", "ticket:cat:DEPOSIT")
    .text("💸 Withdrawal Support", "ticket:cat:WITHDRAWAL")
    .row()
    .text("👤 Account Help", "ticket:cat:ACCOUNT")
    .text("🛡️ Safety / Self-Exclusion", "ticket:cat:SAFETY")
    .row()
    .text("💬 General Inquiry", "ticket:cat:GENERAL")
    .row()
    .text("❌ Cancel", "support_menu");

  await replyOrEdit(ctx, text, { parse_mode: "HTML", reply_markup: kb }, isEdit);
}

export async function renderUserTicketList(ctx: MyContext, userId: number, lang: Language, isEdit = false): Promise<void> {
  const tickets = await db.getUserSupportTickets(ctx.env.DB, userId, 10);
  if (tickets.length === 0) {
    const empty =
      lang === "en"
        ? "📋 <b>MY SUPPORT TICKETS</b>\n\nYou have not created any support tickets yet."
        : lang === "ta"
        ? "📋 <b>என் SUPPORT TICKETS</b>\n\nநீங்கள் இன்னும் எந்த ticket-உம் உருவாக்கவில்லை."
        : "📋 <b>මගේ SUPPORT TICKETS</b>\n\nඔබ තවමත් support tickets කිසිවක් සාදා නොමැත.";
    await replyOrEdit(
      ctx,
      empty,
      {
        parse_mode: "HTML",
        reply_markup: new InlineKeyboard().text("🆕 New Ticket", "ticket:new").row().text("⬅️ Back", "support_menu"),
      },
      isEdit
    );
    return;
  }

  const kb = new InlineKeyboard();
  for (const tk of tickets) {
    const icon = tk.status === "CLOSED" ? "⚫" : tk.status === "PENDING" ? "🔵" : "🟢";
    const subj = String(tk.subject || "Ticket").slice(0, 32);
    kb.text(`${icon} #${tk.id} · ${subj}`, `ticket:view:${tk.id}`).row();
  }
  kb.text("🆕 New Ticket", "ticket:new").text("⬅️ Back", "support_menu");

  await replyOrEdit(
    ctx,
    "📋 <b>MY SUPPORT TICKETS</b>\n\nSelect a ticket to view conversation history or reply:",
    { parse_mode: "HTML", reply_markup: kb },
    isEdit
  );
}

export async function renderTicketThread(
  ctx: MyContext,
  ticketId: number,
  viewerUserId: number,
  isAdminView: boolean,
  lang: Language,
  isEdit = false
): Promise<void> {
  const ticket = await db.getSupportTicketById(ctx.env.DB, ticketId);
  if (!ticket || (!isAdminView && Number(ticket.user_id) !== viewerUserId)) {
    await replyOrEdit(
      ctx,
      "⚠️ Support ticket not found.",
      { parse_mode: "HTML", reply_markup: new InlineKeyboard().text("⬅️ Back", isAdminView ? "admin_tickets" : "ticket:list") },
      isEdit
    );
    return;
  }

  let messages: any[];
  try {
    messages = await db.getSupportTicketMessages(ctx.env.DB, ticketId, 15);
  } catch {
    await replyOrEdit(
      ctx,
      "⚠️ Support ticket history is temporarily unavailable. Please try again shortly.",
      { parse_mode: "HTML", reply_markup: new InlineKeyboard().text("⬅️ Back", isAdminView ? "admin_tickets" : "ticket:list") },
      isEdit
    );
    return;
  }
  const threadLines: string[] = [];

  if (messages.length > 0) {
    for (const m of messages) {
      const who = m.sender_role === "ADMIN" ? "🎧 <b>Support Team</b>" : "👤 <b>User</b>";
      const when = formatSriLankaDateTime(m.created_at);
      threadLines.push(`${who} · <i>${escapeHtml(when)}</i>\n${escapeHtml(m.message)}`);
    }
  } else {
    threadLines.push(`👤 <b>User</b> · <i>${escapeHtml(formatSriLankaDateTime(ticket.created_at))}</i>\n${escapeHtml(ticket.message)}`);
    if (ticket.admin_reply) {
      threadLines.push(`🎧 <b>Support Team</b> · <i>${escapeHtml(formatSriLankaDateTime(ticket.updated_at))}</i>\n${escapeHtml(ticket.admin_reply)}`);
    }
  }

  const text = [
    `🎧 <b>SUPPORT TICKET #${ticket.id}</b>`,
    `Status: <b>${ticketStatusBadge(ticket.status)}</b> · Category: <b>${escapeHtml(ticket.category)}</b>`,
    `Subject: <b>${escapeHtml(ticket.subject)}</b>`,
    ...(isAdminView ? [`User ID: <code>${ticket.user_id}</code>`] : []),
    "━━━━━━━━━━━━━━━━━━",
    threadLines.join("\n\n"),
  ].join("\n");

  const kb = new InlineKeyboard();
  const isClosed = String(ticket.status).toUpperCase() === "CLOSED";
  if (isAdminView) {
    kb.text("💬 Reply to User", `admin_tk:reply:${ticket.id}`);
    if (isClosed) {
      kb.text("🔄 Reopen", `admin_tk:reopen:${ticket.id}`);
    } else {
      kb.text("✅ Close Ticket", `admin_tk:close:${ticket.id}`);
    }
    kb.row().text("⬅️ Tickets Queue", "admin_tickets");
  } else {
    if (isClosed) {
      kb.text("🔄 Reopen Ticket", `ticket:reopen:${ticket.id}`).row();
    } else {
      kb.text("💬 Reply", `ticket:reply:${ticket.id}`)
        .text("✅ Close Ticket", `ticket:close:${ticket.id}`)
        .row();
    }
    kb.text("📋 My Tickets", "ticket:list").text(t(lang).btnBack, "support_menu");
  }

  await replyOrEdit(ctx, text, { parse_mode: "HTML", reply_markup: kb }, isEdit);
}

/**
 * Delivers a support reply notification to a user (respecting notify_support preference),
 * recording a retryable row in notification_deliveries if delivery fails.
 */
export async function notifyUserOfSupportReply(
  runtime: BotRuntime,
  ctx: MyContext,
  targetUserId: number,
  ticketId: number,
  replyText: string
): Promise<boolean> {
  const prefs = await db.getSafetyPreferences(runtime.env.DB, targetUserId).catch(() => null);
  if (prefs && Number(prefs.notify_support ?? 1) === 0) {
    return true; // user opted out of support push notifications
  }

  const html = [
    `🎧 <b>Support Reply — Ticket #${ticketId}</b>`,
    "━━━━━━━━━━━━━━━━━━",
    escapeHtml(replyText),
    "",
    `<i>Use /ticket or Support Centre to reply.</i>`,
  ].join("\n");

  const kb = new InlineKeyboard()
    .text("💬 View & Reply", `ticket:view:${ticketId}`)
    .text("🎧 Support", "support_menu");

  try {
    await ctx.api.sendMessage(targetUserId, html, { parse_mode: "HTML", reply_markup: kb });
    return true;
  } catch (err: any) {
    const errMsg = err?.description || err?.message || String(err);
    await db.enqueueNotificationDelivery(runtime.env.DB, {
      userId: targetUserId,
      category: "SUPPORT",
      referenceType: "SUPPORT_TICKET",
      referenceId: ticketId,
      payloadHtml: html,
      lastError: errMsg,
      retryAfterSec: Number(err?.parameters?.retry_after || 60),
    });
    return false;
  }
}

export function buildCancelTicketKeyboard(lang: Language): InlineKeyboard {
  return cancelKeyboard(lang);
}
