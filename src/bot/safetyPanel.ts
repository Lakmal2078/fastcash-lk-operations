import { InlineKeyboard } from "grammy";
import * as db from "../db";
import type { Language } from "../i18n";
import { escapeHtml, formatSriLankaDateTime } from "../telegram/templates";
import { replyOrEdit, type MyContext } from "./context";

export async function renderSafetyAndNotificationsPanel(
  ctx: MyContext,
  userId: number,
  lang: Language,
  isEdit = false
): Promise<void> {
  const prefs = await db.getSafetyPreferences(ctx.env.DB, userId).catch(() => null);
  const ageConfirmed = Number(prefs?.age_confirmed || 0) === 1;
  const selfExcluded = Number(prefs?.self_excluded || 0) === 1;
  const notifyTx = Number(prefs?.notify_transactions ?? 1) === 1;
  const notifySupport = Number(prefs?.notify_support ?? 1) === 1;
  const notifySports = Number(prefs?.notify_sports ?? 0) === 1;
  const notifyPromo = Number(prefs?.promotional_messages ?? 0) === 1;
  const coolingUntil = prefs?.cooling_off_until ? String(prefs.cooling_off_until) : null;
  const coolingActive = Boolean(coolingUntil && Date.parse(coolingUntil) > Date.now());

  const onOff = (v: boolean) => (v ? "✅ ON" : "⚪ OFF");

  const title =
    lang === "en"
      ? "🛡️ <b>SAFETY, PRIVACY &amp; NOTIFICATIONS</b>"
      : lang === "ta"
      ? "🛡️ <b>பாதுகாப்பு, தனியுரிமை &amp; அறிவிப்புகள்</b>"
      : "🛡️ <b>ආරක්ෂාව, පෞද්ගලිකත්වය සහ දැනුම්දීම්</b>";

  const ageLine = ageConfirmed
    ? lang === "en"
      ? "✅ 18+ Age Confirmation: <b>Confirmed</b>"
      : lang === "ta"
      ? "✅ 18+ வயது உறுதிப்படுத்தல்: <b>உறுதிப்படுத்தப்பட்டது</b>"
      : "✅ 18+ වයස තහවුරු කිරීම: <b>තහවුරු කර ඇත</b>"
    : lang === "en"
    ? "⚠️ 18+ Age Confirmation: <b>Not Confirmed</b>"
    : lang === "ta"
    ? "⚠️ 18+ வயது உறுதிப்படுத்தல்: <b>உறுதிப்படுத்தப்படவில்லை</b>"
    : "⚠️ 18+ වයස තහවුරු කිරීම: <b>තහවුරු කර නොමැත</b>";

  const statusLines: string[] = [ageLine];
  if (selfExcluded) {
    statusLines.push(
      lang === "en"
        ? "🚫 Self-Exclusion: <b>ACTIVE</b> (Deposits &amp; promotions blocked; withdrawals &amp; support remain available)"
        : lang === "ta"
        ? "🚫 சுய விலக்கு (Self-Exclusion): <b>செயலில் உள்ளது</b> (வைப்பு &amp; விளம்பரங்கள் தடை; பணம் பெறுதல் &amp; உதவி கிடைக்கும்)"
        : "🚫 Self-Exclusion: <b>සක්‍රියයි</b> (Deposits සහ Promotions අවහිරයි; Withdrawals සහ Support ලබාගත හැක)"
    );
  } else if (coolingActive && coolingUntil) {
    statusLines.push(
      `⏸️ Cooling-Off Break: <b>Active until ${escapeHtml(formatSriLankaDateTime(coolingUntil))}</b>`
    );
  }

  const body = [
    title,
    "━━━━━━━━━━━━━━━━━━",
    ...statusLines,
    "",
    lang === "en"
      ? "<b>⚙️ Notification Preferences</b>"
      : lang === "ta"
      ? "<b>⚙️ அறிவிப்பு விருப்பங்கள்</b>"
      : "<b>⚙️ දැනුම්දීම් සැකසුම්</b>",
    `• Transaction Updates: <b>${onOff(notifyTx)}</b>`,
    `• Support Ticket Replies: <b>${onOff(notifySupport)}</b>`,
    `• Sports Updates: <b>${onOff(notifySports)}</b>`,
    `• Promotional Messages: <b>${onOff(notifyPromo)}</b>`,
    "",
    lang === "en"
      ? "<i>18+ only. Never wager money you cannot afford to lose. Outcomes are never guaranteed.</i>"
      : lang === "ta"
      ? "<i>18+ மட்டும். இழக்கக்கூடிய தொகையை மட்டுமே பயன்படுத்துங்கள். எந்த முடிவும் உறுதி இல்லை.</i>"
      : "<i>18+ පමණි. අහිමි විය හැකි මුදල පමණක් භාවිතා කරන්න. කිසිදු ප්‍රතිඵලයක් සහතික නොවේ.</i>",
  ].join("\n");

  const kb = new InlineKeyboard();
  if (!ageConfirmed) {
    kb.text(
      lang === "en" ? "✅ Confirm I am 18+" : lang === "ta" ? "✅ எனக்கு 18+ வயது என்பதை உறுதிப்படுத்துகிறேன்" : "✅ මම 18+ බව තහවුරු කරමි",
      "safety:age_confirm"
    ).row();
  }
  kb.text(`💳 Transactions: ${notifyTx ? "ON" : "OFF"}`, "safety:tog:tx")
    .text(`🎧 Support: ${notifySupport ? "ON" : "OFF"}`, "safety:tog:sup")
    .row()
    .text(`⚽ Sports: ${notifySports ? "ON" : "OFF"}`, "safety:tog:sports")
    .text(`📢 Promos: ${notifyPromo ? "ON" : "OFF"}`, "safety:tog:promo")
    .row();

  if (!selfExcluded) {
    kb.text("⏸️ Take a Break (24h)", "safety:cool:24")
      .text("⏸️ Break (7d)", "safety:cool:168")
      .row()
      .text("🚫 Self-Exclusion", "safety:selfex:ask")
      .row();
  }
  kb.text("🎫 Support Ticket", "support_menu").text("⬅️ Back", "back");

  await replyOrEdit(ctx, body, { parse_mode: "HTML", reply_markup: kb }, isEdit);
}
