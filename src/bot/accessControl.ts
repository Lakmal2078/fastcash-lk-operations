import type { Bot } from "grammy";
import type { Env } from "../types";
import type { MyContext } from "./context";

export type ChannelMembershipState = "member" | "non_member" | "unknown";

export type AdminRole = "super_admin" | "operator" | "support";
export type AdminPermission =
  | "panel"
  | "stats"
  | "transactions"
  | "tickets"
  | "broadcast"
  | "channel_post"
  | "health"
  | "audit"
  | "cleanup";

const ROLE_PERMISSIONS: Record<AdminRole, ReadonlySet<AdminPermission>> = {
  super_admin: new Set<AdminPermission>([
    "panel",
    "stats",
    "transactions",
    "tickets",
    "broadcast",
    "channel_post",
    "health",
    "audit",
    "cleanup",
  ]),
  operator: new Set<AdminPermission>([
    "panel",
    "stats",
    "transactions",
    "tickets",
    "health",
    "audit",
  ]),
  support: new Set<AdminPermission>(["panel", "tickets"]),
};

/**
 * Commands that never block or reset an active multi-step form draft.
 */
export const READ_ONLY_COMMANDS: ReadonlySet<string> = new Set([
  "app",
  "id",
  "myid",
  "whoami",
  "limits",
  "track",
  "help",
  "support",
  "faq",
  "safety",
  "tips",
  "freetips",
  "scores",
  "livescores",
  "odds",
  "bestodds",
  "roi",
  "results",
]);

/**
 * Commands that may require official channel membership for non-admins.
 * Withdrawals, support tickets, safety/self-exclusion, privacy, and transaction tracking
 * are NEVER gated behind channel membership.
 */
export const FORCE_JOIN_COMMANDS: ReadonlySet<string> = new Set([
  "tips",
  "freetips",
  "scores",
  "livescores",
  "odds",
  "bestodds",
  "roi",
  "results",
]);

const answeredCallbackContext = new WeakSet<object>();

/**
 * Ensures each Telegram callback query is acknowledged at most once,
 * allowing show_alert popups to be delivered reliably without double-ack errors.
 */
export async function safeAnswerCallbackQuery(
  ctx: MyContext,
  options?: Parameters<MyContext["answerCallbackQuery"]>[0]
): Promise<boolean> {
  if (!ctx.callbackQuery) return false;
  if (answeredCallbackContext.has(ctx)) return false;
  answeredCallbackContext.add(ctx);
  try {
    await ctx.answerCallbackQuery(options);
    return true;
  } catch {
    return false;
  }
}

export function isCallbackAnswered(ctx: MyContext): boolean {
  return answeredCallbackContext.has(ctx);
}

/**
 * Checks whether the update originated in a private 1:1 chat with the bot.
 * Inline callbacks without a message object (e.g. unit test harnesses) are allowed.
 */
export function isPrivateChatContext(ctx: MyContext): boolean {
  const chatType = ctx.chat?.type ?? ctx.callbackQuery?.message?.chat?.type;
  if (!chatType) return true;
  return chatType === "private";
}

/**
 * Resolves the granular role for an admin user.
 * Any user ID listed in ADMIN_IDS defaults to `super_admin` for backwards compatibility.
 * Optional `ADMIN_ROLES_JSON` (e.g. `{"12345":"operator","67890":"support"}`) can assign narrower roles.
 */
export function resolveAdminRole(
  env: Partial<Env>,
  adminIds: ReadonlySet<number>,
  userId: number
): AdminRole | null {
  const rolesRaw = (env as Record<string, unknown>).ADMIN_ROLES_JSON;
  if (typeof rolesRaw === "string" && rolesRaw.trim()) {
    try {
      const parsed = JSON.parse(rolesRaw) as Record<string, string>;
      const role = parsed[String(userId)];
      if (role === "super_admin" || role === "operator" || role === "support") {
        return role;
      }
    } catch {
      // ignore invalid ADMIN_ROLES_JSON and fall back to ADMIN_IDS
    }
  }
  if (adminIds.has(userId)) return "super_admin";
  return null;
}

export function hasAdminPermission(
  env: Partial<Env>,
  adminIds: ReadonlySet<number>,
  userId: number,
  permission: AdminPermission
): boolean {
  const role = resolveAdminRole(env, adminIds, userId);
  if (!role) return false;
  return ROLE_PERMISSIONS[role].has(permission);
}

/**
 * Verifies channel membership and explicitly distinguishes between:
 * - "member": confirmed creator/administrator/member/active restricted member
 * - "non_member": explicitly left/kicked/not found in channel
 * - "unknown": API/network/permission error (callers can handle explicitly without confusing it with verified membership)
 */
export async function checkChannelAccess(
  bot: Bot<MyContext>,
  channelUsername: string | undefined,
  userId: number
): Promise<{ status: ChannelMembershipState; isMember: boolean }> {
  if (!channelUsername || channelUsername.trim() === "") {
    return { status: "unknown", isMember: true };
  }

  let clean = channelUsername.trim();
  if (clean.toLowerCase().endsWith("_bot")) {
    return { status: "unknown", isMember: true };
  }
  if (!clean.startsWith("@") && !/^-?\d+$/.test(clean)) {
    clean = `@${clean}`;
  }

  try {
    const chat = await bot.api.getChat(clean);
    if (chat?.type === "private") {
      return { status: "unknown", isMember: true };
    }
    const member = await bot.api.getChatMember(clean, userId);
    if (!member || typeof member.status !== "string") {
      return { status: "unknown", isMember: true };
    }
    if (["creator", "administrator", "member"].includes(member.status)) {
      return { status: "member", isMember: true };
    }
    if (member.status === "restricted" && Boolean((member as { is_member?: boolean }).is_member)) {
      return { status: "member", isMember: true };
    }
    return { status: "non_member", isMember: false };
  } catch (err: any) {
    const desc = String(err?.description || err?.message || err || "").toLowerCase();
    if (
      desc.includes("member not found") ||
      desc.includes("user not found") ||
      desc.includes("participant_id_invalid")
    ) {
      return { status: "non_member", isMember: false };
    }
    console.warn("[AccessControl] Channel membership check returned unknown state:", desc.slice(0, 160));
    return { status: "unknown", isMember: true };
  }
}
