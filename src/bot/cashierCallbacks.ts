import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { PaymentMethod, t, type Language } from "../i18n";
import { backupReceiptToR2 } from "../r2Storage";
import { escapeHtml } from "../telegram/templates";
import { getTransactionLimits, validateTransactionAmount } from "../utils";
import type { BotRuntime, CallbackInput, MyContext } from "./context";
import { cancelKeyboard, confirmDepositKeyboard, depositStepKeyboard, paymentMethodKeyboard, quickAmountKeyboard } from "./keyboards";
import { getMethodDisplayName, getPaymentMethodInstructions } from "./payments";
import { maskSensitiveId } from "./tracker";
import type { Transactions } from "./transactions";

export const CASHIER_DRAFT_TTL_MS = 20 * 60_000;

export function createCashierDraftId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
}

export function isCashierDraftExpired(createdAt?: number): boolean {
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt)) return false;
  return Date.now() - createdAt > CASHIER_DRAFT_TTL_MS;
}

export async function renderCashierReviewScreen(
  ctx: MyContext,
  kind: "DEPOSIT" | "WITHDRAWAL",
  draftData: Record<string, any>,
  lang: Language
): Promise<void> {
  const draftId = String(draftData.draftId || createCashierDraftId());
  const methodName = getMethodDisplayName(draftData.method, lang);
  const amountNum = Number(draftData.amount || 0);
  const isDeposit = kind === "DEPOSIT";

  const lines = [
    "<b>FAST X CASH · CASHIER CENTRE</b>",
    isDeposit ? "💳 <b>DEPOSIT REQUEST — STEP 5 OF 5 (REVIEW)</b>" : "💸 <b>WITHDRAWAL REQUEST — STEP 5 OF 5 (REVIEW)</b>",
    "━━━━━━━━━━━━━━━━━━",
    `🏦 Payment Method: <b>${escapeHtml(methodName)}</b>`,
    ...(isDeposit
      ? [`📸 Receipt: <b>${draftData.photo ? "Received ✅" : "Not Attached"}</b>`]
      : [`🏛️ Destination: <code>${escapeHtml(maskSensitiveId(draftData.destinationAccount))}</code>`]),
    `👤 Player ID: <code>${escapeHtml(maskSensitiveId(draftData.playerId))}</code>`,
    `💰 Submitted Amount: <b>LKR ${amountNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>`,
    ...(!isDeposit ? ["🔐 Security Code: <b>Provided (Protected)</b>"] : []),
    "━━━━━━━━━━━━━━━━━━",
    lang === "en"
      ? "<i>Please review your details carefully before confirming.</i>"
      : lang === "ta"
      ? "<i>உறுதிப்படுத்தும் முன் விவரங்களை கவனமாக சரிபார்க்கவும்.</i>"
      : "<i>තොරතුරු නිවැරදිදැයි පරීක්ෂා කිරීමෙන් පසු පමණක් ඉල්ලීම තහවුරු කරන්න.</i>",
  ];

  const kb = new InlineKeyboard()
    .text(lang === "en" ? "✅ Confirm Request" : lang === "ta" ? "✅ உறுதிப்படுத்து" : "✅ ඉල්ලීම තහවුරු කරන්න", `txrev:ok:${draftId}`)
    .row()
    .text("✏️ Edit Amount", `txrev:amt:${draftId}`)
    .text("✏️ Edit Player ID", `txrev:pid:${draftId}`)
    .row()
    .text("❌ Cancel", `txrev:can:${draftId}`);

  await ctx.reply(lines.join("\n"), { parse_mode: "HTML", reply_markup: kb });
}

export function createCashierCallbacks(runtime: BotRuntime, transactions: Transactions) {
  const { env, mainMenu } = runtime;
  const { handleDepositExecution, handleWithdrawalExecution, notifyR2ScreenshotUploadToAdminChannel } = transactions;

  return async ({ ctx, lang }: CallbackInput) => {
    const data = ctx.callbackQuery.data;
    const user = ctx.from;
    const dict = t(lang);

    // Explicit photo confirmation gate (Phase 1 privacy fix)
    if (data === "photo_confirm:ignore") {
      await db.clearUserState(env.DB, user.id);
      const msg =
        lang === "en"
          ? "✅ Photo ignored. Nothing was stored or shared."
          : lang === "ta"
          ? "✅ புகைப்படம் புறக்கணிக்கப்பட்டது. எதுவும் சேமிக்கப்படவில்லை."
          : "✅ ඡායාරූපය ඉවතලන ලදී. කිසිවක් ගබඩා කර නැත.";
      await ctx.editMessageText(msg, { reply_markup: mainMenu(user.id, lang) }).catch(() =>
        ctx.reply(msg, { reply_markup: mainMenu(user.id, lang) })
      );
      return;
    }

    if (data === "photo_confirm:receipt") {
      const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id);
      if (restricted.restricted) {
        await db.clearUserState(env.DB, user.id);
        await ctx.reply(
          "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting. Withdrawals and Support remain available.",
          { reply_markup: mainMenu(user.id, lang) }
        );
        return;
      }

      const state = await db.getUserState(env.DB, user.id);
      const fileId = state?.state === "pending_photo_confirm" ? String(state.data?.photo || "") : "";
      if (!fileId || isCashierDraftExpired(state?.data?.createdAt)) {
        await db.clearUserState(env.DB, user.id);
        await ctx.reply("⚠️ Photo confirmation expired. Please start Deposit or Confirm Deposit again.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      const r2Meta = await backupReceiptToR2(env, env.BOT_TOKEN, fileId, `conf_${user.id}_${Date.now()}`);
      if (r2Meta) {
        await notifyR2ScreenshotUploadToAdminChannel(ctx, user, r2Meta, { photoFileId: fileId });
      }
      await db.setUserState(env.DB, user.id, "confirm_deposit_player_id", {
        draftId: createCashierDraftId(),
        createdAt: Date.now(),
        method: "BOC",
        photo: fileId,
        r2Meta,
        r2Url: r2Meta?.r2Url || null,
        isConfirmationWorkflow: true,
      });
      await ctx.reply(`*STEP 3 OF 5 — ACCOUNT*\n\n${dict.photoReceived}`, {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    // Final Review confirmation / edit / cancel callbacks
    if (data.startsWith("txrev:")) {
      const [, action, draftId] = data.split(":");
      const state = await db.getUserState(env.DB, user.id);

      if (action === "can") {
        await db.clearUserState(env.DB, user.id);
        await ctx.editMessageText(dict.cancelled, { reply_markup: mainMenu(user.id, lang) }).catch(() =>
          ctx.reply(dict.cancelled, { reply_markup: mainMenu(user.id, lang) })
        );
        return;
      }

      if (
        !state ||
        (state.state !== "deposit_review" && state.state !== "withdraw_review") ||
        String(state.data?.draftId || "") !== draftId
      ) {
        await ctx.reply("⚠️ This transaction draft has expired or was already submitted.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      if (isCashierDraftExpired(state.data?.createdAt)) {
        await db.clearUserState(env.DB, user.id);
        await ctx.reply("⚠️ Transaction draft expired after 20 minutes. Please start a fresh request.", {
          reply_markup: mainMenu(user.id, lang),
        });
        return;
      }

      const isDeposit = state.state === "deposit_review";
      if (action === "amt") {
        const nextState = isDeposit ? "deposit_amount" : "withdraw_amount";
        await db.setUserState(env.DB, user.id, nextState, { ...state.data, editingFromReview: true, createdAt: Date.now() });
        const { min, max } = getTransactionLimits(env);
        const stepPrompt = isDeposit
          ? dict.depositStepAmount(String(state.data.playerId || ""), min, max)
          : dict.withdrawStepAmount(String(state.data.playerId || ""), min, max);
        await ctx.reply(stepPrompt, {
          parse_mode: "Markdown",
          reply_markup: quickAmountKeyboard(isDeposit ? "dep_amt" : "wd_amt", lang, min, max),
        });
        return;
      }

      if (action === "pid") {
        const nextState = isDeposit ? "deposit_player_id" : "withdraw_player_id";
        await db.setUserState(env.DB, user.id, nextState, { ...state.data, editingFromReview: true, createdAt: Date.now() });
        const pidPrompt = isDeposit
          ? dict.photoReceived
          : dict.withdrawStepPlayerId(String(state.data.destinationAccount || ""));
        await ctx.reply(pidPrompt, {
          parse_mode: "Markdown",
          reply_markup: cancelKeyboard(lang),
        });
        return;
      }

      if (action === "ok") {
        const claimed = await db.claimUserStateTransition(
          env.DB,
          user.id,
          state.state,
          isDeposit ? "deposit_submitting" : "withdraw_submitting"
        );
        if (!claimed) {
          await ctx.reply("⚠️ Your request is already being submitted.");
          return;
        }
        try {
          if (isDeposit) {
            const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id);
            if (restricted.restricted) {
              await db.clearUserState(env.DB, user.id);
              await ctx.reply("🛡️ Deposits are paused due to your responsible-gaming setting.", {
                reply_markup: mainMenu(user.id, lang),
              });
              return;
            }
            await handleDepositExecution(ctx, user, state.data, Number(state.data.amount), lang);
          } else {
            await handleWithdrawalExecution(
              ctx,
              user,
              state.data,
              String(state.data.securityCodeHash || state.data.securityCode || ""),
              lang
            );
          }
        } catch (err) {
          await db.setUserState(env.DB, user.id, state.state, state.data).catch(() => {});
          throw err;
        }
        return;
      }
      return;
    }

    // Deposit start -> Choose Payment Method (enforce self-exclusion / cooling-off)
    if (data === "deposit") {
      const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id);
      if (restricted.restricted) {
        await ctx.reply(
          "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting. Withdrawals and Support remain fully available.",
          { reply_markup: mainMenu(user.id, lang) }
        );
        return;
      }
      await db.clearUserState(env.DB, user.id);
      await ctx.editMessageText(`STEP 1 OF 5 — METHOD\n\n${dict.selectDepositMethod}`, {
        parse_mode: "Markdown",
        reply_markup: paymentMethodKeyboard("pay_dep", lang),
      });
      return;
    }

    // Selected Deposit Payment Method
    if (data.startsWith("pay_dep:")) {
      const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id);
      if (restricted.restricted) {
        await ctx.reply(
          "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting.",
          { reply_markup: mainMenu(user.id, lang) }
        );
        return;
      }
      const method = data.split(":")[1] as PaymentMethod;
      const existingState = await db.getUserState(env.DB, user.id).catch(() => null);
      const prefillAmount =
        existingState?.state === "deposit_prefill" &&
        typeof existingState.data?.prefillAmount === "number" &&
        Number.isFinite(existingState.data.prefillAmount) &&
        existingState.data.prefillAmount > 0
          ? existingState.data.prefillAmount
          : undefined;
      await db.setUserState(env.DB, user.id, "deposit_photo", {
        method,
        draftId: createCashierDraftId(),
        createdAt: Date.now(),
        ...(prefillAmount !== undefined ? { prefillAmount } : {}),
      });
      const methodName = getMethodDisplayName(method, lang);
      const instructions = getPaymentMethodInstructions(method, env, lang);
      await ctx.editMessageText(`STEP 2 OF 5 — RECEIPT\n\n${dict.depositStepPhoto(methodName, instructions)}`, {
        parse_mode: "Markdown",
        reply_markup: depositStepKeyboard(lang),
      });
      return;
    }

    // Confirm Deposit start -> Show prompt and bank selection
    if (data === "confirm_deposit") {
      const restricted = await db.isUserRestrictedFromDeposits(env.DB, user.id);
      if (restricted.restricted) {
        await ctx.reply(
          "🛡️ Deposits are currently paused on your account due to your responsible-gaming setting.",
          { reply_markup: mainMenu(user.id, lang) }
        );
        return;
      }
      await db.setUserState(env.DB, user.id, "confirm_deposit_photo", {
        method: "BOC",
        draftId: createCashierDraftId(),
        createdAt: Date.now(),
        isConfirmationWorkflow: true,
      });
      await ctx.editMessageText(`STEP 1 OF 5 — RECEIPT\n\n${dict.confirmDepositPrompt}`, {
        parse_mode: "Markdown",
        reply_markup: confirmDepositKeyboard(lang),
      });
      return;
    }

    // Selected Bank / Wallet in Confirm Deposit flow
    if (data.startsWith("conf_dep:")) {
      const method = data.split(":")[1] as PaymentMethod;
      await db.setUserState(env.DB, user.id, "confirm_deposit_photo", {
        method,
        draftId: createCashierDraftId(),
        createdAt: Date.now(),
        isConfirmationWorkflow: true,
      });
      const methodName = getMethodDisplayName(method, lang);
      const promptText =
        lang === "en"
          ? `📸 *STEP 2 OF 5 — RECEIPT (${methodName})*\n\nPlease upload the screenshot or photo of your transaction receipt/slip.`
          : lang === "ta"
          ? `📸 *படி 2 / 5 — ரசீது (${methodName})*\n\nஉங்கள் பரிவர்த்தனை ரசீது அல்லது Screenshot-ஐ அனுப்பவும்.`
          : `📸 *පියවර 2 / 5 — රිසිට්පත (${methodName})*\n\nකරුණාකර ඔබ මුදල් ගෙවූ Slip එකෙහි හෝ Transaction Screenshot එකෙහි ඡායාරූපයක් (Photo) මෙහි එවන්න.`;
      await ctx.editMessageText(promptText, {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    // Withdraw start -> Choose Payment Method (NEVER blocked by self-exclusion or force-join)
    if (data === "withdraw") {
      await db.clearUserState(env.DB, user.id);
      await ctx.editMessageText(`STEP 1 OF 5 — METHOD\n\n${dict.selectWithdrawMethod}`, {
        parse_mode: "Markdown",
        reply_markup: paymentMethodKeyboard("pay_wd", lang),
      });
      return;
    }

    // Selected Withdraw Payment Method
    if (data.startsWith("pay_wd:")) {
      const method = data.split(":")[1] as PaymentMethod;
      await db.setUserState(env.DB, user.id, "withdraw_details", {
        method,
        draftId: createCashierDraftId(),
        createdAt: Date.now(),
      });
      const methodName = getMethodDisplayName(method, lang);
      await ctx.editMessageText(`STEP 2 OF 5 — ACCOUNT\n\n${dict.withdrawStepDetails(methodName)}`, {
        parse_mode: "Markdown",
        reply_markup: cancelKeyboard(lang),
      });
      return;
    }

    // Quick Amount selection for Deposit -> goes to Final Review (Step 5 of 5)
    if (data.startsWith("dep_amt:")) {
      const state = await db.getUserState(env.DB, user.id);
      if (state && (state.state === "deposit_amount" || state.state === "confirm_deposit_amount")) {
        const rawAmount = data.split(":")[1];
        const { min, max } = getTransactionLimits(env);
        const validation = validateTransactionAmount(rawAmount, min, max);

        if (!validation.valid) {
          if (validation.error === "BELOW_MIN") {
            await ctx.reply(dict.amountBelowMin(min), { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
          } else if (validation.error === "ABOVE_MAX") {
            await ctx.reply(dict.amountAboveMax(max), { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
          } else {
            await ctx.reply(dict.invalidAmount, { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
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
              ? `🛡️ This amount exceeds your personal responsible-gaming deposit limit of *LKR ${personalCap.limitLkr.toLocaleString()}*. Please choose a lower amount.`
              : lang === "ta"
              ? `🛡️ இந்தத் தொகை உங்கள் தனிப்பட்ட வைப்பு வரம்பான *LKR ${personalCap.limitLkr.toLocaleString()}*-ஐ மீறுகிறது.`
              : `🛡️ මෙම මුදල ඔබ විසින් සකසා ඇති පුද්ගලික තැන්පතු සීමාව (*LKR ${personalCap.limitLkr.toLocaleString()}*) ඉක්මවයි.`;
          await ctx.reply(capMsg, { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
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
    }

    // Quick Amount selection for Withdrawal
    if (data.startsWith("wd_amt:")) {
      const state = await db.getUserState(env.DB, user.id);
      if (state && state.state === "withdraw_amount") {
        const rawAmount = data.split(":")[1];
        const { min, max } = getTransactionLimits(env);
        const validation = validateTransactionAmount(rawAmount, min, max);

        if (!validation.valid) {
          if (validation.error === "BELOW_MIN") {
            await ctx.reply(dict.amountBelowMin(min), { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
          } else if (validation.error === "ABOVE_MAX") {
            await ctx.reply(dict.amountAboveMax(max), { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
          } else {
            await ctx.reply(dict.invalidAmount, { parse_mode: "Markdown", reply_markup: cancelKeyboard(lang) });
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
    }

    return "unhandled" as const;
  };
}
