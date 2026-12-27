import { Bot, Context, InlineKeyboard } from "grammy";
import { AsyncLocalStorage } from "node:async_hooks";
import { getContactConfig } from "../config";
import * as db from "../db";
import { Language } from "../i18n";
import type { Env } from "../types";

export const executionContextStorage = new AsyncLocalStorage<{
  waitUntil?: (promise: Promise<unknown>) => void;
  env?: Env;
}>();

export type MyContext = Context & {
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
};

export interface BotRuntime {
  bot: Bot<MyContext>;
  env: Env;
  config: ReturnType<typeof getContactConfig>;
  adminIds: Set<number>;
  mainMenu: (userId: number, lang: Language) => InlineKeyboard;
}

export interface CallbackInput {
  ctx: import("grammy").Filter<MyContext, "callback_query:data">;
  lang: Language;
}

export async function getUserLang(database: import("../types").D1Database, userId: number): Promise<Language> {
  try {
    const user = await db.getUser(database, userId);
    return (user?.language as Language) || "si";
  } catch (err) {
    console.warn("[Bot] getUserLang D1 fallback to 'si':", err);
    return "si";
  }
}

/** Edit the current message when possible, falling back to sending a new reply. */
export async function replyOrEdit(
  ctx: Context,
  text: string,
  options?: Parameters<Context["reply"]>[1],
  isEdit = false
): Promise<void> {
  if (isEdit) {
    try {
      await ctx.editMessageText(text, options as Parameters<Context["editMessageText"]>[1]);
      return;
    } catch (err: any) {
      const desc = String(err?.description || err?.message || "").toLowerCase();
      if (desc.includes("message is not modified")) return;
    }
  }
  await ctx.reply(text, options);
}
