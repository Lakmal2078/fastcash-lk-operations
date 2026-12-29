import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { t, type Language } from "../i18n";
import { escapeHtml, formatSriLankaDateTime } from "../telegram/templates";
import { replyOrEdit, type MyContext } from "./context";

export function maskSensitiveId(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "—";
  if (s.length <= 4) return "••••";
  return `••••${s.slice(-4)}`;
}

function statusBadge(status: string): string {
  const up = String(status || "PENDING").toUpperCase();
  if (up === "APPROVED") return "✅ Approved";
  if (up === "REJECTED") return "❌ Rejected";
  return "⏳ Pending";
}

/**
 * Renders real, database-verified transaction tracking details for a user.
 * Never fabricates unrecorded intermediate statuses (such as "Under Review").
 */
export async function renderTransactionTracker(
  ctx: MyContext,
  userId: number,
  lang: Language,
  txId?: number | null,
  isEdit = false,
  preferredKind?: "DEPOSIT" | "WITHDRAWAL"
): Promise<void> {
  const dict = t(lang);

  if (txId && Number.isSafeInteger(txId) && txId > 0) {
    const found = await db.getUserTransactionForTracking(ctx.env.DB, userId, txId, preferredKind);
    if (!found) {
      const msg =
        lang === "en"
          ? `🔍 <b>Transaction #${txId} not found</b>\n\nPlease verify your request number or view your recent requests below.`
          : lang === "ta"
          ? `🔍 <b>பரிவர்த்தனை #${txId} காணப்படவில்லை</b>\n\nஉங்கள் கோரிக்கை எண்ணை சரிபார்க்கவும்.`
          : `🔍 <b>ගනුදෙනු අංක #${txId} හමු නොවීය</b>\n\nකරුණාකර ඔබගේ request අංකය පරීක්ෂා කරන්න.`;
      await replyOrEdit(
        ctx,
        msg,
        {
          parse_mode: "HTML",
          reply_markup: new InlineKeyboard().text("📋 Recent Requests", "track_tx").row().text(dict.btnBack, "menu_cat:cashier"),
        },
        isEdit
      );
      return;
    }

    const { kind, row } = found;
    const createdStr = formatSriLankaDateTime(row.created_at);
    const updatedStr = row.updated_at ? formatSriLankaDateTime(row.updated_at) : null;
    const isDeposit = kind === "DEPOSIT";
    const status = String(row.status || "PENDING").toUpperCase();

    const timeline: string[] = [
      `• ✅ Request Submitted — <i>${escapeHtml(createdStr)}</i>`,
    ];

    if (isDeposit && row.photo_file_id) {
      timeline.push(`• ✅ Receipt Received — <i>${escapeHtml(createdStr)}</i>`);
    }

    if (status === "PENDING") {
      timeline.push("• ⏳ Pending Admin Review — <i>Awaiting verification</i>");
      timeline.push("• ⚪ Final Decision — <i>Not yet decided</i>");
    } else if (status === "APPROVED") {
      timeline.push(`• ✅ Approved — <i>${escapeHtml(updatedStr || createdStr)}</i>`);
    } else if (status === "REJECTED") {
      const reasonLine = row.rejection_reason ? ` (${escapeHtml(row.rejection_reason)})` : "";
      timeline.push(`• ❌ Rejected — <i>${escapeHtml(updatedStr || createdStr)}</i>${reasonLine}`);
    }

    const text = [
      "🔎 <b>TRANSACTION TRACKER</b>",
      "━━━━━━━━━━━━━━━━━━",
      `🆔 <b>${isDeposit ? "Deposit" : "Withdrawal"} Request #${row.id}</b>`,
      `📋 Status: <b>${statusBadge(status)}</b>`,
      `💰 Amount: <b>LKR ${Number(row.amount || 0).toLocaleString()}</b>`,
      `🏦 Method: <b>${escapeHtml(row.payment_method || "BANK")}</b>`,
      `👤 Player ID: <code>${escapeHtml(maskSensitiveId(row.player_id))}</code>`,
      "",
      "<b>Timeline (Verified DB Records)</b>",
      ...timeline,
    ].join("\n");

    const refreshCb = `track_tx:${isDeposit ? "dep" : "wd"}:${row.id}`;
    const kb = new InlineKeyboard()
      .text("🔄 Refresh Status", refreshCb)
      .text("🎧 Support", "support_menu")
      .row()
      .text("📋 All Recent", "track_tx")
      .text(dict.btnBack, "menu_cat:cashier");

    await replyOrEdit(ctx, text, { parse_mode: "HTML", reply_markup: kb }, isEdit);
    return;
  }

  // No specific txId: show recent transactions as selectable tracker buttons
  const history = await db.getUserHistory(ctx.env.DB, userId);
  const combined = [
    ...history.deposits.map((d: any) => ({ kind: "DEPOSIT" as const, ...d })),
    ...history.withdrawals.map((w: any) => ({ kind: "WITHDRAWAL" as const, ...w })),
  ]
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))
    .slice(0, 6);

  if (combined.length === 0) {
    const emptyMsg =
      lang === "en"
        ? "🔎 <b>TRANSACTION TRACKER</b>\n\nYou have no deposit or withdrawal requests yet."
        : lang === "ta"
        ? "🔎 <b>பரிவர்த்தனை கண்காணிப்பு</b>\n\nஉங்களுக்கு இதுவரை கோரிக்கைகள் எதுவும் இல்லை."
        : "🔎 <b>ගනුදෙනු තත්ත්ව පරීක්ෂාව (TRANSACTION TRACKER)</b>\n\nඔබගේ ගනුදෙනු ඉල්ලීම් කිසිවක් තවමත් වාර්තා වී නොමැත.";
    await replyOrEdit(
      ctx,
      emptyMsg,
      { parse_mode: "HTML", reply_markup: new InlineKeyboard().text(dict.btnBack, "menu_cat:cashier") },
      isEdit
    );
    return;
  }

  const kb = new InlineKeyboard();
  for (const item of combined) {
    const icon = item.status === "APPROVED" ? "✅" : item.status === "REJECTED" ? "❌" : "⏳";
    const prefix = item.kind === "DEPOSIT" ? "DEP" : "WD";
    const kindCode = item.kind === "DEPOSIT" ? "dep" : "wd";
    kb.text(
      `${icon} ${prefix} #${item.id} — LKR ${Number(item.amount || 0).toLocaleString()} (${item.status})`,
      `track_tx:${kindCode}:${item.id}`
    ).row();
  }
  kb.text("🔄 Refresh", "track_tx").text(dict.btnBack, "menu_cat:cashier");

  const header =
    lang === "en"
      ? "🔎 <b>TRANSACTION TRACKER</b>\n\nSelect a request below to view its verified status timeline (or run <code>/track &lt;id&gt;</code>):"
      : lang === "ta"
      ? "🔎 <b>பரிவர்த்தனை கண்காணிப்பு</b>\n\nவிவரங்களைப் பார்க்க கீழே ஒரு கோரிக்கையைத் தேர்ந்தெடுக்கவும்:"
      : "🔎 <b>ගනුදෙනු තත්ත්ව පරීක්ෂාව</b>\n\nසත්‍යාපිත තත්ත්වය බැලීමට පහත ඉල්ලීමක් තෝරන්න (හෝ <code>/track &lt;id&gt;</code> භාවිතා කරන්න):";

  await replyOrEdit(ctx, header, { parse_mode: "HTML", reply_markup: kb }, isEdit);
}
