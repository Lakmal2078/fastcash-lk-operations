import { isR2Configured, putObject } from "./r2Storage";
import type { Env } from "./types";

/** Keys that must never appear in logs in cleartext (snake_case & camelCase). */
const SENSITIVE_KEY_RE =
  /^(security_?code|password|token|secret|destination_?account|account_?number|otp|pin)$/i;
const IDEMPOTENCY_KEY_RE = /^idempotency_?key$/i;

function sanitizeIdempotencyKeyValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const parts = value.split(":");
  // Withdrawal idempotency keys may embed a raw destination account after the 5th colon
  // (e.g. WD:userId:playerId:amount:method:destinationAccount)
  if (parts.length >= 6 && parts[0].toUpperCase() === "WD") {
    return `${parts.slice(0, 5).join(":")}:[REDACTED]`;
  }
  return value;
}

/**
 * Recursive redaction of sensitive fields before serialization.
 */
export function redactSensitiveFields<T>(input: T): T {
  if (input == null || typeof input !== "object") return input;
  if (Array.isArray(input)) return input.map((item) => redactSensitiveFields(item)) as T;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = "[REDACTED]";
    } else if (IDEMPOTENCY_KEY_RE.test(key)) {
      out[key] = sanitizeIdempotencyKeyValue(value);
    } else if (value && typeof value === "object") {
      out[key] = redactSensitiveFields(value);
    } else {
      out[key] = value;
    }
  }
  return out as T;
}

export type TransactionCategory = "DEPOSIT" | "WITHDRAWAL";
export type TransactionAction = "CREATED" | "APPROVED" | "REJECTED";

export interface TransactionAuditData {
  category: TransactionCategory;
  action: TransactionAction;
  transactionId: number | string;
  userId: number;
  username?: string | null;
  playerId: string;
  amount: number;
  currency?: string;
  method: string;
  status: string;
  performedBy?: {
    adminId?: number;
    adminUsername?: string | null;
  };
  details?: Record<string, unknown>;
}

export interface TransactionAuditRecord extends TransactionAuditData {
  type: "TRANSACTION_AUDIT";
  eventId: string;
  timestamp: string;
  colomboTime: string;
  currency: string;
}

export interface BotErrorData {
  severity?: "ERROR" | "WARN" | "CRITICAL";
  source: string;
  message: string;
  stack?: string;
  errorDetails?: unknown;
  context?: {
    updateId?: number;
    userId?: number;
    username?: string | null;
    chatId?: number;
    flow?: string;
    payload?: unknown;
  };
}

export interface BotErrorRecord extends BotErrorData {
  type: "BOT_ERROR";
  eventId: string;
  timestamp: string;
  colomboTime: string;
  severity: "ERROR" | "WARN" | "CRITICAL";
}

function generateEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now()}_${Date.now().toString(36)}`;
}

function getColomboTime(date: Date = new Date()): string {
  try {
    return date.toLocaleString("si-LK", {
      timeZone: "Asia/Colombo",
      dateStyle: "medium",
      timeStyle: "medium",
    });
  } catch {
    return date.toISOString();
  }
}

function getDateFolder(date: Date = new Date()): { year: string; month: string; day: string } {
  return {
    year: String(date.getUTCFullYear()),
    month: String(date.getUTCMonth() + 1).padStart(2, "0"),
    day: String(date.getUTCDate()).padStart(2, "0"),
  };
}

/**
 * Captures structured transaction events and persists them to Cloudflare R2
 * under logs/transactions/YYYY/MM/DD/ for compliance, auditing, and ledger tracking.
 */
export async function logTransactionAudit(
  env: Env,
  data: TransactionAuditData,
  waitUntil?: (promise: Promise<unknown>) => void
): Promise<string | null> {
  const now = new Date();
  const eventId = generateEventId();
  const { year, month, day } = getDateFolder(now);

  const fullRecord: TransactionAuditRecord = redactSensitiveFields({
    type: "TRANSACTION_AUDIT",
    eventId,
    timestamp: now.toISOString(),
    colomboTime: getColomboTime(now),
    currency: data.currency || "LKR",
    ...data,
  });

  // Structured console log for local / container monitoring (no sensitive fields).
  console.log(
    `[AUDIT_TRANSACTION] ${fullRecord.category} ${fullRecord.action} #${fullRecord.transactionId} ` +
      `User:${fullRecord.userId} Player:${fullRecord.playerId} LKR:${fullRecord.amount} Method:${fullRecord.method}`
  );

  if (!isR2Configured(env)) {
    return null;
  }

  const key = `logs/transactions/${year}/${month}/${day}/tx_${data.category.toLowerCase()}_${data.transactionId}_${data.action.toLowerCase()}_${Date.now()}.json`;

  const uploadTask = (async () => {
    try {
      await putObject(env, key, JSON.stringify(fullRecord, null, 2), "application/json; charset=utf-8");
      return key;
    } catch (err) {
      console.error(`[R2 Logger] Failed to upload transaction audit log ${key}:`, err);
      return null;
    }
  })();

  if (waitUntil) {
    waitUntil(uploadTask);
  } else {
    uploadTask.catch(() => {});
  }

  return key;
}

/**
 * Captures structured bot errors and system faults, persisting them to Cloudflare R2
 * under logs/errors/YYYY/MM/DD/ for rapid debugging, RCA, and alerting.
 */
export async function logBotError(
  env: Env,
  data: BotErrorData,
  waitUntil?: (promise: Promise<unknown>) => void
): Promise<string | null> {
  const now = new Date();
  const eventId = generateEventId();
  const { year, month, day } = getDateFolder(now);

  const fullRecord: BotErrorRecord = redactSensitiveFields({
    type: "BOT_ERROR",
    eventId,
    timestamp: now.toISOString(),
    colomboTime: getColomboTime(now),
    severity: data.severity || "ERROR",
    ...data,
  });

  // Structured error log for local / container monitoring
  console.error(
    `[AUDIT_ERROR] Source:${fullRecord.source} Severity:${fullRecord.severity} ` +
      `User:${fullRecord.context?.userId || "N/A"} Message:${fullRecord.message}`
  );

  if (!isR2Configured(env)) {
    return null;
  }

  const key = `logs/errors/${year}/${month}/${day}/err_${Date.now()}_${eventId.slice(0, 8)}.json`;

  const uploadTask = (async () => {
    try {
      await putObject(env, key, JSON.stringify(fullRecord, null, 2), "application/json; charset=utf-8");
      return key;
    } catch (err) {
      console.error(`[R2 Logger] Failed to upload error audit log ${key}:`, err);
      return null;
    }
  })();

  if (waitUntil) {
    waitUntil(uploadTask);
  } else {
    uploadTask.catch(() => {});
  }

  return key;
}

/** Log a configuration warning without persisting operational contact details. */
export function logConfigWarning(message: string): void {
  console.warn("[CONFIG] " + message);
}
