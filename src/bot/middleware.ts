import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { t } from "../i18n";
import { DEFAULT_TIPS_BLOCK_MESSAGE, RateLimiter } from "../rateLimit";
import {
  checkChannelAccess,
  FORCE_JOIN_COMMANDS,
  isPrivateChatContext,
  READ_ONLY_COMMANDS,
} from "./accessControl";
import { BotRuntime, executionContextStorage, getUserLang } from "./context";
import { appendContactButtons } from "./keyboards";

export function registerMiddleware(runtime: BotRuntime) {
  const { bot, env, adminIds } = runtime;

  // Recoverable webhook update deduplication:
  // Claims PROCESSING before handler execution, marks COMPLETED on success,
  // and marks FAILED on uncaught errors so Telegram HTTP 500 retries can safely reprocess.
  bot.use(async (ctx, next) => {
    const updateId = ctx.update?.update_id;
    let claimedUpdate = false;
    if (typeof updateId === "number" && Number.isFinite(updateId)) {
      try {
        const claimed = await db.claimTelegramUpdate(env.DB, updateId);
        if (!claimed) return;
        claimedUpdate = true;
      } catch (err) {
        console.warn("[Middleware] update_id deduplication skipped:", err);
      }
    }
    try {
      await next();
      if (claimedUpdate && typeof updateId === "number") {
        await db.completeTelegramUpdate(env.DB, updateId);
      }
    } catch (err) {
      if (claimedUpdate && typeof updateId === "number") {
        const msg = err instanceof Error ? err.message : String(err);
        await db.failTelegramUpdate(env.DB, updateId, msg);
      }
      throw err;
    }
  });

  // Membership updates are delivered only when the bot is an administrator
  // of the tracked channel and the webhook subscribes to chat_member.
  bot.on("chat_member", async (ctx) => {
    const update = ctx.chatMember;
    const trackedChat = String(env.CHANNEL_USERNAME || env.TIPS_CHANNEL_ID || "").trim();
    if (!trackedChat) return;
    const expectedChat = trackedChat.replace(/^@/, "");
    const actualChat = String(update.chat.id);
    if (actualChat !== expectedChat && update.chat.username?.toLowerCase() !== expectedChat.toLowerCase()) return;

    const isMember = (member: typeof update.new_chat_member) =>
      ["creator", "administrator", "member"].includes(member.status) ||
      (member.status === "restricted" && Boolean(member.is_member));
    const wasMember = isMember(update.old_chat_member);
    const nowMember = isMember(update.new_chat_member);
    if (wasMember === nowMember) return;

    await db.recordChannelMemberUpdate(env.DB, {
      updateId: ctx.update.update_id,
      chatId: actualChat,
      userId: update.new_chat_member.user.id,
      username: update.new_chat_member.user.username,
      isMember: nowMember,
      inviteLink: update.invite_link?.invite_link,
      occurredAt: update.date,
    });
  });

  // 🛡️ Global, per-user & command-specific rate limiting — runs BEFORE every handler.
  // Admins listed in ADMIN_IDS are exempt; deposits/withdrawals keep their own
  // stricter DB-backed limits in fraud.ts on top of this.
  // Command-specific limits protect high-overhead betting tips queries (/tips, /freetips)
  // and other slash commands against automated spamming.
  const rateLimiter = new RateLimiter({
    db: env.DB,
    windowMs: 60_000,
    maxPerUser: 20,
    maxGlobal: 300,
    exemptUserIds: [...adminIds],
    // Max 10 slash commands per minute for regular commands
    defaultCommandLimit: {
      windowMs: 60_000,
      maxPerUser: 10,
    },
    // Stricter limit on betting tips queries to prevent API flood & automated scraping:
    // max 5 tips queries per minute per user
    commandLimits: {
      tips: {
        windowMs: 60_000,
        maxPerUser: 5,
        blockMessage: DEFAULT_TIPS_BLOCK_MESSAGE,
      },
      freetips: {
        windowMs: 60_000,
        maxPerUser: 5,
        blockMessage: DEFAULT_TIPS_BLOCK_MESSAGE,
      },
      scores: {
        windowMs: 60_000,
        maxPerUser: 5,
        blockMessage: DEFAULT_TIPS_BLOCK_MESSAGE,
      },
      odds: {
        windowMs: 60_000,
        maxPerUser: 5,
        blockMessage: DEFAULT_TIPS_BLOCK_MESSAGE,
      },
      bestodds: {
        windowMs: 60_000,
        maxPerUser: 5,
        blockMessage: DEFAULT_TIPS_BLOCK_MESSAGE,
      },
    },
  });
  bot.use(rateLimiter.middleware());

  // Attach env and waitUntil to context
  bot.use(async (ctx, next) => {
    const workerCtx = executionContextStorage.getStore();
    ctx.env = workerCtx?.env ?? env;
    ctx.waitUntil = (promise: Promise<unknown>) => {
      if (workerCtx && typeof workerCtx.waitUntil === "function") {
        workerCtx.waitUntil(promise);
      } else {
        promise.catch((err) => console.error("[Background Task Error]:", err));
      }
    };
    await next();
  });

  // ========== Command & Message Processing Middleware ==========
  // Ensures ALL commands (e.g. /start, /menu, /help, /deposit, /withdraw, /cancel, /language, etc.)
  // are reliably detected, normalized, and executed:
  // 1. Handles mobile keyboard auto-capitalization (e.g. /Start, /MENU, /Deposit, /Help)
  // 2. Trims leading whitespace (e.g. "  /start")
  // 3. Normalizes bot mention suffixes in private chats or when directed to this bot (e.g. /start@fastxbetcash_bot)
  // 4. Injects bot_command entity at offset 0 so grammY's command routers always match
  // 5. Clears active user form state when a slash command is sent so users are never trapped in a multi-step form
  bot.use(async (ctx, next) => {
    if (ctx.message?.text) {
      const rawText = ctx.message.text;
      const trimmed = rawText.trimStart();
      if (trimmed.startsWith("/")) {
        const match = trimmed.match(/^(\/[a-zA-Z0-9_]+)(@\w+)?(\s.*)?$/s);
        if (match) {
          const cmdName = match[1].toLowerCase();
          const atPart = match[2] ? match[2].toLowerCase() : "";
          const restArgs = match[3] || "";

          let normalizedCommand = cmdName;
          let myUsername: string | undefined;
          try {
            myUsername = ctx.me?.username?.toLowerCase();
          } catch {}

          if (atPart) {
            if (ctx.chat?.type === "private" || (myUsername && atPart.slice(1) === myUsername)) {
              normalizedCommand = cmdName;
            } else {
              normalizedCommand = cmdName + atPart;
            }
          }

          const normalizedFullText = normalizedCommand + restArgs;
          ctx.message.text = normalizedFullText;

          const cmdLength = normalizedCommand.length;
          const otherEntities = (ctx.message.entities || []).filter(
            (e) => e.type !== "bot_command" && e.offset >= rawText.length - restArgs.length
          );
          ctx.message.entities = [
            { type: "bot_command", offset: 0, length: cmdLength },
            ...otherEntities,
          ];

          // Preserve active form drafts for read-only commands; clear only on mutating/reset commands
          if (ctx.from) {
            const gatedCmd = normalizedCommand.slice(1);
            const privateOnlyCommands = new Set([
              "deposit", "withdraw", "confirm_deposit", "confirm", "ticket", "track",
              "safety", "dashboard", "account", "history", "transactions", "admin", "panel", "stats", "auditlog",
            ]);
            if (privateOnlyCommands.has(gatedCmd) && !isPrivateChatContext(ctx)) {
              await ctx.reply("🔒 Please use this command in a private chat with the bot.");
              return;
            }

            if (!READ_ONLY_COMMANDS.has(gatedCmd)) {
              try {
                await db.clearUserState(env.DB, ctx.from.id);
              } catch (err) {
                console.warn("[Middleware] Warning clearing user state:", err);
              }
            }

            // Enforce channel membership ONLY on optional sports content commands
            // (never blocking withdrawals, support tickets, safety/self-exclusion, privacy, or tracking)
            if (FORCE_JOIN_COMMANDS.has(gatedCmd) && !adminIds.has(ctx.from.id)) {
              const check = await checkChannelAccess(bot, ctx.env.CHANNEL_USERNAME, ctx.from.id);
              if (check.status === "non_member") {
                const lang = await getUserLang(ctx.env.DB, ctx.from.id);
                const dict = t(lang);
                const channelLink = ctx.env.CHANNEL_URL || "https://t.me/fast_xbet_official_tips";
                const kb = new InlineKeyboard()
                  .url(dict.joinChannelBtn, channelLink)
                  .row()
                  .text(dict.checkJoinBtn, "check_channel_join");
                await ctx.reply(dict.forceJoinMsg, { reply_markup: appendContactButtons(kb, lang, runtime.config) });
                return;
              }
            }
          }
        }
      }
    }
    await next();
  });

  return rateLimiter;
}
