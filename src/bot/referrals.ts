import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { t } from "../i18n";
import { escapeHtml } from "../telegram/templates";
import { getUserLang, MyContext, replyOrEdit } from "./context";

/**
 * Privacy-safe Referral Summary:
 * Discloses aggregate referral counts only — never exposes third-party names,
 * @usernames, individual deposit amounts, or other users' financial activity.
 */
export async function renderReferralDashboard(ctx: MyContext, userId: number, editMessage = false) {
  let botUsername = (ctx.env.BOT_USERNAME || "fast_1xbetcash_bot").replace(/^@/, "");
  try {
    const me = await ctx.api.getMe();
    if (me.username) botUsername = me.username;
  } catch (e) {
    console.error("Failed to get bot info", e);
  }

  const lang = await getUserLang(ctx.env.DB, userId);
  const dict = t(lang);
  const refLink = `https://t.me/${botUsername}?start=ref${userId}`;
  const summary = await db.getUserReferralSummary(ctx.env.DB, userId);

  const shareText = encodeURIComponent(
    lang === "en"
      ? `Join FAST X CASH Official Bot for fast account services and sports intelligence:\n${refLink}`
      : lang === "ta"
      ? `FAST X CASH அதிகாரப்பூர்வ Bot இல் இணையுங்கள்:\n${refLink}`
      : `FAST X CASH නිල Bot සමඟ සම්බන්ධ වන්න:\n${refLink}`
  );
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${shareText}`;

  const heading =
    lang === "en"
      ? "👥 <b>REFERRAL SUMMARY</b>"
      : lang === "ta"
      ? "👥 <b>பரிந்துரை சுருக்கம் (REFERRAL SUMMARY)</b>"
      : "👥 <b>REFERRAL සාරාංශය</b>";

  const totalLabel = lang === "en" ? "Total Referrals" : lang === "ta" ? "மொத்த பரிந்துரைகள்" : "මුළු Referrals";
  const activeLabel = lang === "en" ? "Verified Registrations" : lang === "ta" ? "பதிவு செய்தவர்கள்" : "සක්‍රිය ලියාපදිංචි";
  const linkLabel = lang === "en" ? "Personal Referral Link" : lang === "ta" ? "உங்கள் பரிந்துரை இணைப்பு" : "ඔබගේ Referral Link එක";
  const privacyNote =
    lang === "en"
      ? "🔒 <i>Other users' personal information and financial activity are not disclosed.</i>"
      : lang === "ta"
      ? "🔒 <i>பிற பயனர்களின் தனிப்பட்ட தகவல்கள் மற்றும் நிதி நடவடிக்கைகள் பகிரப்படமாட்டாது.</i>"
      : "🔒 <i>වෙනත් පරිශීලකයින්ගේ පෞද්ගලික තොරතුරු හෝ මූල්‍ය ගනුදෙනු හෙළිදරව් නොකෙරේ.</i>";

  const text = [
    heading,
    "━━━━━━━━━━━━━━━━━━",
    "",
    `📊 ${totalLabel}: <b>${summary.totalReferrals.toLocaleString()}</b>`,
    `✅ ${activeLabel}: <b>${summary.activeReferrals.toLocaleString()}</b>`,
    "",
    `🔗 <b>${linkLabel}:</b>`,
    `<code>${escapeHtml(refLink)}</code>`,
    "",
    privacyNote,
  ].join("\n");

  const kb = new InlineKeyboard()
    .url(lang === "en" ? "📤 Share on Telegram" : lang === "ta" ? "📤 Telegram இல் பகிரவும்" : "📤 Telegram හි බෙදාගන්න", shareUrl)
    .row()
    .text(lang === "en" ? "🔄 Refresh" : lang === "ta" ? "🔄 புதுப்பி" : "🔄 නැවත පූරණය", "ref_refresh")
    .text(dict.btnBack, "back");

  await replyOrEdit(ctx, text, { parse_mode: "HTML", reply_markup: kb, link_preview_options: { is_disabled: true } }, editMessage);
}
