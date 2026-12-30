import type { DepositRow, WithdrawalRow, D1Database, SystemStats, ReferralItem, AdminActionRow, DailyTrendItem } from "./types";
import { getSlPeriodWindow, getSlTodayRange, SL_OFFSET_MINUTES } from "./admin/period";

/** Convert LKR major units (e.g. 1500.50) to integer cents. Avoids floating-point drift. */
export function toCents(amountLkr: number): number {
  if (!Number.isFinite(amountLkr) || amountLkr < 0) {
    throw new Error("Invalid amount");
  }
  return Math.round(amountLkr * 100);
}

/** Convert a strictly positive LKR transaction amount to integer cents. */
export function toPositiveCents(amountLkr: number): number {
  if (!Number.isFinite(amountLkr) || amountLkr <= 0) {
    throw new Error("Amount must be greater than zero");
  }
  const cents = Math.round(amountLkr * 100);
  if (cents <= 0) throw new Error("Amount must be greater than zero");
  return cents;
}

/** Convert integer cents back to LKR major units for display / business logic. */
export function fromCents(cents: number): number {
  if (cents == null || !Number.isFinite(cents)) return 0;
  return cents / 100;
}

export interface RateLimitBucketSpec {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitBucketState {
  bucket_key: string;
  count: number;
  reset_at: number;
  consumed?: boolean;
}

/** Atomically consumes one slot in each bucket, shared by every Worker isolate. */
export async function consumeRateLimitBuckets(
  db: D1Database,
  buckets: RateLimitBucketSpec[],
  now = Date.now()
): Promise<RateLimitBucketState[]> {
  if (buckets.length === 0) return [];
  if (!db.batch) throw new Error("D1 batch support is required for atomic rate limiting");

  const keys = buckets.map((bucket) => bucket.key);
  const statements = [
    ...buckets.map((bucket) =>
      db.prepare(
        "INSERT OR IGNORE INTO rate_limit_buckets (bucket_key, count, reset_at, max_count) VALUES (?, 0, ?, ?)"
      ).bind(bucket.key, now + Math.max(1, bucket.windowMs), Math.max(1, Math.floor(bucket.limit)))
    ),
    db.prepare(
      `UPDATE rate_limit_buckets
       SET count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
           reset_at = CASE WHEN reset_at <= ? THEN CASE bucket_key ${buckets.map(() => "WHEN ? THEN ?").join(" ")} END ELSE reset_at END
       WHERE bucket_key IN (${keys.map(() => "?").join(", ")})
         AND NOT EXISTS (
           SELECT 1 FROM rate_limit_buckets
           WHERE bucket_key IN (${keys.map(() => "?").join(", ")})
             AND reset_at > ?
             AND count >= max_count
         )`
    ).bind(
      now,
      now,
      ...buckets.flatMap((bucket) => [bucket.key, now + Math.max(1, bucket.windowMs)]),
      ...keys,
      ...keys,
      now
    ),
  ];

  const batchResults = await db.batch(statements);
  const consumed = (batchResults[batchResults.length - 1]?.meta?.changes ?? 0) === buckets.length;
  const result = await db
    .prepare(`SELECT bucket_key, count, reset_at FROM rate_limit_buckets WHERE bucket_key IN (${keys.map(() => "?").join(", ")})`)
    .bind(...keys)
    .all<RateLimitBucketState>();
  return (result.results || []).map((state) => ({ ...state, consumed }));
}

/** Read a failure counter without consuming an attempt. */
export async function getRateLimitBucket(
  db: D1Database,
  key: string
): Promise<RateLimitBucketState | null> {
  return db
    .prepare("SELECT bucket_key, count, reset_at FROM rate_limit_buckets WHERE bucket_key = ?")
    .bind(key)
    .first<RateLimitBucketState>();
}

/** Increment a failure-only counter; expired windows restart at one. */
export async function recordRateLimitFailure(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): Promise<RateLimitBucketState | null> {
  return db
    .prepare(
      `INSERT INTO rate_limit_buckets (bucket_key, count, reset_at, max_count)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         count = CASE WHEN rate_limit_buckets.reset_at <= ? THEN 1 ELSE rate_limit_buckets.count + 1 END,
         reset_at = CASE WHEN rate_limit_buckets.reset_at <= ? THEN excluded.reset_at ELSE rate_limit_buckets.reset_at END,
         max_count = excluded.max_count
       RETURNING bucket_key, count, reset_at`
    )
    .bind(key, now + windowMs, limit, now, now)
    .first<RateLimitBucketState>();
}

export async function clearRateLimitBucket(db: D1Database, key: string): Promise<void> {
  await db.prepare("DELETE FROM rate_limit_buckets WHERE bucket_key = ?").bind(key).run();
}

export async function cleanupExpiredRateLimitBuckets(db: D1Database, now = Date.now()): Promise<number> {
  const [bucketResult, eventResult] = await Promise.all([
    db.prepare("DELETE FROM rate_limit_buckets WHERE reset_at <= ?").bind(now).run(),
    db.prepare("DELETE FROM rate_limit_events WHERE expires_at_ms <= ?").bind(now).run(),
  ]);
  return (bucketResult.meta?.changes ?? 0) + (eventResult.meta?.changes ?? 0);
}

/**
 * Atomically consumes one attempt if fewer than limit accepted attempts remain
 * in the key's rolling window. The conditional INSERT is a single SQLite write
 * statement, so concurrent Worker isolates cannot both pass a stale COUNT check.
 */
export async function consumeRollingRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): Promise<boolean> {
  const safeLimit = Math.floor(limit);
  if (!key.trim() || !Number.isSafeInteger(safeLimit) || safeLimit < 1 ||
      !Number.isSafeInteger(windowMs) || windowMs < 1 ||
      !Number.isSafeInteger(now) || !Number.isSafeInteger(now + windowMs)) {
    throw new Error("Invalid rolling rate-limit parameters");
  }

  // Cleanup is an optimization only; the insert predicate independently checks expiry.
  await db.prepare("DELETE FROM rate_limit_events WHERE bucket_key = ? AND expires_at_ms <= ?").bind(key, now).run();

  const inserted = await db.prepare("INSERT INTO rate_limit_events (bucket_key, occurred_at_ms, expires_at_ms) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM rate_limit_events WHERE bucket_key = ? AND expires_at_ms > ?) < ? RETURNING id")
    .bind(key, now, now + windowMs, key, now, safeLimit)
    .first<{ id: number }>();

  return inserted !== null;
}

/** Look up a committed transaction after an idempotency-key uniqueness race. */
async function idByKey(
  db: D1Database,
  table: "deposits" | "withdrawals",
  idempotencyKey: string
): Promise<number | null> {
  const row = await db
    .prepare(`SELECT id FROM ${table} WHERE idempotency_key = ? AND deleted_at IS NULL`)
    .bind(idempotencyKey)
    .first<{ id: number }>();
  return row?.id != null ? Number(row.id) : null;
}

function mapDepositRow(row: any): DepositRow | null {
  if (!row) return null;
  return {
    ...row,
    amount: fromCents(Number(row.amount)),
  };
}

function mapWithdrawalRow(row: any): WithdrawalRow | null {
  if (!row) return null;
  // Never expose stored security codes (HMAC/hash). Mask any residual plaintext.
  const raw = row.security_code != null ? String(row.security_code) : "";
  const masked = raw
    ? raw.startsWith("hmac-sha256:") || raw.startsWith("sha256:")
      ? "[REDACTED]"
      : "****"
    : null;
  return {
    ...row,
    amount: fromCents(Number(row.amount)),
    security_code: masked,
  };
}

/**
 * HMAC-SHA-256 of a withdrawal security code using a dedicated pepper.
 * Never store plaintext. Prefix allows future algorithm rotation.
 * Throws if pepper is missing or too short (callers must provision SECURITY_CODE_PEPPER).
 */
export async function hashSecurityCode(code: string, pepper: string): Promise<string> {
  const keyMaterial = (pepper || "").trim();
  if (keyMaterial.length < 16) {
    throw new Error("SECURITY_CODE_PEPPER must be at least 16 characters");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(keyMaterial),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(code.trim()));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `hmac-sha256:${hex}`;
}

export async function saveUser(
  db: D1Database,
  userId: number,
  username: string | null,
  firstName: string | null,
  referredBy: number | null,
  language: "si" | "en" | "ta" = "si"
) {
  await db
    .prepare(
      `INSERT INTO users (user_id, username, first_name, referred_by, language)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET 
         username = excluded.username, 
         first_name = excluded.first_name,
         language = COALESCE(users.language, excluded.language)`
    )
    .bind(userId, username, firstName, referredBy, language)
    .run();
}

export async function getUser(db: D1Database, userId: number): Promise<import("./types").UserRow | null> {
  return db
    .prepare(`SELECT user_id, username, first_name, referred_by, language, created_at FROM users WHERE user_id = ?`)
    .bind(userId)
    .first<import("./types").UserRow>();
}

export async function setUserLanguage(db: D1Database, userId: number, language: "si" | "en" | "ta") {
  await db
    .prepare(`UPDATE users SET language = ? WHERE user_id = ?`)
    .bind(language, userId)
    .run();
}

export async function addReferral(db: D1Database, referrerId: number, referredId: number) {
  if (referrerId === referredId) return;
  await db
    .prepare(
      `INSERT OR IGNORE INTO referrals (referrer_id, referred_id) VALUES (?, ?)`
    )
    .bind(referrerId, referredId)
    .run();
}

export async function setUserState(
  db: D1Database,
  userId: number,
  state: string,
  data: Record<string, any> = {}
) {
  await db
    .prepare(
      `INSERT INTO user_state (user_id, state, data, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET state = excluded.state, data = excluded.data, updated_at = datetime('now')`
    )
    .bind(userId, state, JSON.stringify(data))
    .run();
}

export async function getUserState(db: D1Database, userId: number) {
  const row = await db
    .prepare(`SELECT state, data FROM user_state WHERE user_id = ?`)
    .bind(userId)
    .first<{ state: string; data: string }>();
  if (!row) return null;
  return { state: row.state, data: JSON.parse(row.data || "{}") };
}

export async function clearUserState(db: D1Database, userId: number) {
  await db.prepare(`DELETE FROM user_state WHERE user_id = ?`).bind(userId).run();
}

/**
 * Atomically transitions a user_state row from expectedState to nextState.
 * Returns true only for the single winner in concurrent callback/click races.
 */
export async function claimUserStateTransition(
  db: D1Database,
  userId: number,
  expectedState: string,
  nextState: string
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE user_state
       SET state = ?, updated_at = datetime('now')
       WHERE user_id = ? AND state = ?`
    )
    .bind(nextState, userId, expectedState)
    .run();
  return (result.meta?.changes ?? 0) === 1;
}

/**
 * Remove orphaned / stale user_state rows older than maxAgeHours (default 24h).
 * Call periodically (e.g. on worker startup or cron) to prevent accumulation.
 */
export async function cleanupStaleUserStates(db: D1Database, maxAgeHours: number = 24): Promise<number> {
  const result = await db
    .prepare(
      `DELETE FROM user_state WHERE updated_at < datetime('now', ?)`
    )
    .bind(`-${maxAgeHours} hours`)
    .run();
  return result.meta?.changes ?? 0;
}

export async function getLatestTipPost(db: D1Database): Promise<{
  id: number;
  scheduled_key: string;
  slot_time: string;
  status: string;
  market: string | null;
  selection: string | null;
  error: string | null;
  message_id: number | null;
  attempt_count: number;
  lease_expires_at: string | null;
  updated_at: string;
  posted_at: string | null;
}> {
  const row = await db
    .prepare(
      `SELECT id, scheduled_key, slot_time, status, market, selection, error, message_id, attempt_count, lease_expires_at, updated_at, posted_at
       FROM tip_posts ORDER BY id DESC LIMIT 1`
    )
    .first<{
      id: number;
      scheduled_key: string;
      slot_time: string;
      status: string;
      market: string | null;
      selection: string | null;
      error: string | null;
      message_id: number | null;
      attempt_count: number;
      lease_expires_at: string | null;
      updated_at: string;
      posted_at: string | null;
    }>();
  if (!row) throw new Error("No free tips execution records found.");
  return row;
}

/**
 * Atomically insert a deposit and clear the user's multi-step state.
 * Uses D1 batch when available so the two operations succeed or fail together.
 */
export async function addDeposit(
  db: D1Database,
  userId: number,
  username: string | null,
  playerId: string,
  amountLkr: number,
  photoFileId: string | null,
  paymentMethod: string = "BANK",
  r2Url: string | null = null,
  idempotencyKey?: string | null
): Promise<number> {
  const amountCents = toPositiveCents(amountLkr);

  if (idempotencyKey) {
    const existing = await idByKey(db, "deposits", idempotencyKey);
    if (existing != null) return existing;
  }

  const recentDupe = await db
    .prepare(
      `SELECT id FROM deposits
       WHERE user_id = ? AND player_id = ? AND amount = ? AND status = 'PENDING' AND deleted_at IS NULL
         AND (photo_file_id = ? OR (photo_file_id IS NULL AND ? IS NULL))
         AND created_at >= datetime('now', '-5 minutes')
       ORDER BY id DESC LIMIT 1`
    )
    .bind(userId, playerId, amountCents, photoFileId, photoFileId)
    .first<{ id: number }>();
  if (recentDupe?.id) return Number(recentDupe.id);

  const insertStmt = db
    .prepare(
      `INSERT INTO deposits (user_id, username, player_id, amount, payment_method, photo_file_id, r2_url, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
    )
    .bind(userId, username, playerId, amountCents, paymentMethod, photoFileId, r2Url, idempotencyKey ?? null);
  const clearStmt = db.prepare(`DELETE FROM user_state WHERE user_id = ?`).bind(userId);

  const recoverFromRace = async (err: unknown): Promise<number> => {
    if (idempotencyKey) {
      const winnerId = await idByKey(db, "deposits", idempotencyKey);
      if (winnerId != null) return winnerId;
    }
    throw err;
  };

  if (typeof db.batch === "function") {
    let results;
    try {
      results = await db.batch([insertStmt, clearStmt]);
    } catch (err) {
      return recoverFromRace(err);
    }
    const first = results?.[0];
    const id = first?.results?.[0]?.id ?? first?.meta?.last_row_id;
    if (id != null && Number(id) > 0) return Number(id);
    if (idempotencyKey) {
      const committedId = await idByKey(db, "deposits", idempotencyKey);
      if (committedId != null) return committedId;
    }
    throw new Error("Deposit insert succeeded but D1 did not return its row id");
  }

  let result: { id: number } | null;
  try {
    result = await insertStmt.first<{ id: number }>();
  } catch (err) {
    return recoverFromRace(err);
  }
  await clearStmt.run();
  if (result?.id == null) throw new Error("Deposit insert did not return its row id");
  return Number(result.id);
}

export async function updateDepositR2Url(db: D1Database, id: number, r2Url: string) {
  await db
    .prepare(`UPDATE deposits SET r2_url = ?, updated_at = datetime('now') WHERE id = ? AND deleted_at IS NULL`)
    .bind(r2Url, id)
    .run();
}

/**
 * Atomically insert a withdrawal and clear the user's multi-step state.
 */
export async function addWithdrawal(
  db: D1Database,
  userId: number,
  username: string | null,
  playerId: string,
  amountLkr: number,
  securityCode: string | null,
  paymentMethod: string = "BANK",
  destinationAccount: string | null = null,
  idempotencyKey?: string | null,
  legacyIdempotencyKey?: string | null
): Promise<number> {
  const amountCents = toPositiveCents(amountLkr);

  const keys = [...new Set([idempotencyKey, legacyIdempotencyKey].filter((key): key is string => Boolean(key)))];
  for (const key of keys) {
    const existing = key === legacyIdempotencyKey && key !== idempotencyKey
      ? await db
          .prepare(`SELECT id FROM withdrawals WHERE idempotency_key = ? AND payment_method = ? AND deleted_at IS NULL`)
          .bind(key, paymentMethod)
          .first<{ id: number }>()
          .then((row) => row?.id != null ? Number(row.id) : null)
      : await idByKey(db, "withdrawals", key);
    if (existing != null) return existing;
  }

  const recentDupe = await db
    .prepare(
      `SELECT id FROM withdrawals
       WHERE user_id = ? AND player_id = ? AND amount = ? AND payment_method = ?
         AND status = 'PENDING' AND deleted_at IS NULL
         AND IFNULL(destination_account, '') = IFNULL(?, '')
         AND created_at >= datetime('now', '-5 minutes')
       ORDER BY id DESC LIMIT 1`
    )
    .bind(userId, playerId, amountCents, paymentMethod, destinationAccount)
    .first<{ id: number }>();
  if (recentDupe?.id) return Number(recentDupe.id);

  const insertStmt = db
    .prepare(
      `INSERT INTO withdrawals (user_id, username, player_id, amount, payment_method, destination_account, security_code, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
    )
    .bind(userId, username, playerId, amountCents, paymentMethod, destinationAccount, securityCode, idempotencyKey ?? null);
  const clearStmt = db.prepare(`DELETE FROM user_state WHERE user_id = ?`).bind(userId);

  const recoverFromRace = async (err: unknown): Promise<number> => {
    if (idempotencyKey) {
      const winnerId = await idByKey(db, "withdrawals", idempotencyKey);
      if (winnerId != null) return winnerId;
    }
    throw err;
  };

  if (typeof db.batch === "function") {
    let results;
    try {
      results = await db.batch([insertStmt, clearStmt]);
    } catch (err) {
      return recoverFromRace(err);
    }
    const first = results?.[0];
    const id = first?.results?.[0]?.id ?? first?.meta?.last_row_id;
    if (id != null && Number(id) > 0) return Number(id);
    if (idempotencyKey) {
      const committedId = await idByKey(db, "withdrawals", idempotencyKey);
      if (committedId != null) return committedId;
    }
    throw new Error("Withdrawal insert succeeded but D1 did not return its row id");
  }

  let result: { id: number } | null;
  try {
    result = await insertStmt.first<{ id: number }>();
  } catch (err) {
    return recoverFromRace(err);
  }
  await clearStmt.run();
  if (result?.id == null) throw new Error("Withdrawal insert did not return its row id");
  return Number(result.id);
}

export async function getPendingDeposits(db: D1Database, limit: number = 50) {
  const safeLimit = Math.max(1, Math.min(limit, 100));
  const res = await db
    .prepare(
      `SELECT id, user_id, username, player_id, amount, payment_method, photo_file_id, r2_url, created_at
       FROM deposits WHERE status = 'PENDING' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ?`
    )
    .bind(safeLimit)
    .all<any>();
  return {
    ...res,
    results: (res.results || []).map((r) => mapDepositRow(r)!),
  };
}

export async function getPendingWithdrawals(db: D1Database, limit: number = 50) {
  const safeLimit = Math.max(1, Math.min(limit, 100));
  const res = await db
    .prepare(
      `SELECT id, user_id, username, player_id, amount, payment_method, destination_account, security_code, created_at
       FROM withdrawals WHERE status = 'PENDING' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ?`
    )
    .bind(safeLimit)
    .all<any>();
  return {
    ...res,
    results: (res.results || []).map((r) => mapWithdrawalRow(r)!),
  };
}

export async function getDepositById(db: D1Database, id: number) {
  const row = await db
    .prepare(
      `SELECT id, user_id, username, player_id, amount, payment_method, photo_file_id, r2_url, status, created_at, deleted_at
       FROM deposits WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(id)
    .first<any>();
  return mapDepositRow(row);
}

export async function getWithdrawalById(db: D1Database, id: number) {
  const row = await db
    .prepare(
      `SELECT id, user_id, username, player_id, amount, payment_method, destination_account, security_code, status, created_at, deleted_at
       FROM withdrawals WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(id)
    .first<any>();
  return mapWithdrawalRow(row);
}

export async function updateDepositStatus(
  db: D1Database,
  id: number,
  status: "APPROVED" | "REJECTED",
  operatorId?: number | null,
  actionNote?: string | null
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE deposits SET status = ?, operator_id = COALESCE(?, operator_id), action_note = COALESCE(?, action_note), updated_at = datetime('now')
       WHERE id = ? AND status = 'PENDING' AND deleted_at IS NULL`
    )
    .bind(status, operatorId ?? null, actionNote ?? null, id)
    .run();
  const changes = result.meta?.changes ?? (result.success ? 1 : 0);
  return Boolean(result.success && changes > 0);
}

export async function updateWithdrawalStatus(
  db: D1Database,
  id: number,
  status: "APPROVED" | "REJECTED",
  operatorId?: number | null,
  actionNote?: string | null
): Promise<boolean> {
  // Clear security_code on terminal status so residual hashes/plaintext are not retained.
  const result = await db
    .prepare(
      `UPDATE withdrawals SET status = ?, security_code = NULL, operator_id = COALESCE(?, operator_id), action_note = COALESCE(?, action_note), updated_at = datetime('now')
       WHERE id = ? AND status = 'PENDING' AND deleted_at IS NULL`
    )
    .bind(status, operatorId ?? null, actionNote ?? null, id)
    .run();
  const changes = result.meta?.changes ?? (result.success ? 1 : 0);
  return Boolean(result.success && changes > 0);
}

/** Soft-delete a deposit (preserves audit trail). */
export async function softDeleteDeposit(db: D1Database, id: number): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE deposits SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(id)
    .run();
  const changes = result.meta?.changes ?? (result.success ? 1 : 0);
  return Boolean(result.success && changes > 0);
}

/** Soft-delete a withdrawal (preserves audit trail). */
export async function softDeleteWithdrawal(db: D1Database, id: number): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE withdrawals SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(id)
    .run();
  const changes = result.meta?.changes ?? (result.success ? 1 : 0);
  return Boolean(result.success && changes > 0);
}

export async function getUserHistory(db: D1Database, userId: number) {
  const deposits = await db
    .prepare(
      `SELECT id, amount, payment_method, status, created_at FROM deposits WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 10`
    )
    .bind(userId)
    .all();
  const withdrawals = await db
    .prepare(
      `SELECT id, amount, payment_method, status, created_at FROM withdrawals WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 10`
    )
    .bind(userId)
    .all();

  const mapAmt = (rows: any[]) =>
    (rows || []).map((r) => ({ ...r, amount: fromCents(Number(r.amount)) }));

  return {
    deposits: mapAmt(deposits.results),
    withdrawals: mapAmt(withdrawals.results),
  };
}

export interface MiniAppTransactionItem {
  id: number;
  kind: "DEPOSIT" | "WITHDRAWAL";
  amount: number;
  paymentMethod: string;
  status: string;
  hasReceipt: boolean;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export async function getUserTransactionsForMiniApp(
  db: D1Database,
  userId: number,
  limit = 15
): Promise<MiniAppTransactionItem[]> {
  const safeLimit = Math.max(1, Math.min(30, Math.floor(limit)));
  const [depRes, wdRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, amount, payment_method, status, photo_file_id, rejection_reason, created_at, updated_at
         FROM deposits
         WHERE user_id = ? AND deleted_at IS NULL
         ORDER BY created_at DESC LIMIT ?`
      )
      .bind(userId, safeLimit)
      .all()
      .catch(async () =>
        db
          .prepare(
            `SELECT id, amount, payment_method, status, photo_file_id, created_at
             FROM deposits
             WHERE user_id = ? AND deleted_at IS NULL
             ORDER BY created_at DESC LIMIT ?`
          )
          .bind(userId, safeLimit)
          .all()
      ),
    db
      .prepare(
        `SELECT id, amount, payment_method, status, rejection_reason, created_at, updated_at
         FROM withdrawals
         WHERE user_id = ? AND deleted_at IS NULL
         ORDER BY created_at DESC LIMIT ?`
      )
      .bind(userId, safeLimit)
      .all()
      .catch(async () =>
        db
          .prepare(
            `SELECT id, amount, payment_method, status, created_at
             FROM withdrawals
             WHERE user_id = ? AND deleted_at IS NULL
             ORDER BY created_at DESC LIMIT ?`
          )
          .bind(userId, safeLimit)
          .all()
      ),
  ]);

  const items: MiniAppTransactionItem[] = [];
  for (const row of (depRes.results || []) as Record<string, unknown>[]) {
    items.push({
      id: Number(row.id),
      kind: "DEPOSIT",
      amount: fromCents(Number(row.amount || 0)),
      paymentMethod: String(row.payment_method || "UNKNOWN"),
      status: String(row.status || "PENDING").toUpperCase(),
      hasReceipt: Boolean(row.photo_file_id),
      rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
      createdAt: String(row.created_at || ""),
      updatedAt: row.updated_at ? String(row.updated_at) : null,
    });
  }
  for (const row of (wdRes.results || []) as Record<string, unknown>[]) {
    items.push({
      id: Number(row.id),
      kind: "WITHDRAWAL",
      amount: fromCents(Number(row.amount || 0)),
      paymentMethod: String(row.payment_method || "UNKNOWN"),
      status: String(row.status || "PENDING").toUpperCase(),
      hasReceipt: false,
      rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
      createdAt: String(row.created_at || ""),
      updatedAt: row.updated_at ? String(row.updated_at) : null,
    });
  }

  items.sort((a, b) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : b.id - a.id));
  return items.slice(0, safeLimit);
}

export async function getStats(db: D1Database, now: Date = new Date()): Promise<SystemStats> {
  const today = getSlTodayRange(now);
  const [totalUsers, todayUsers, depStats, wdStats] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as c FROM users`).first<{ c: number }>(),
    db
      .prepare(`SELECT COUNT(*) as c FROM users WHERE created_at >= ? AND created_at < ?`)
      .bind(today.startUtcSql, today.endUtcSql)
      .first<{ c: number }>(),
    db
      .prepare(`
        SELECT 
          COUNT(CASE WHEN status = 'PENDING' THEN 1 END) as pending_count,
          COUNT(CASE WHEN status = 'APPROVED' THEN 1 END) as approved_count,
          COALESCE(SUM(CASE WHEN status = 'APPROVED' THEN amount ELSE 0 END), 0) as approved_volume_cents,
          COUNT(CASE WHEN status = 'REJECTED' THEN 1 END) as rejected_count,
          COALESCE(SUM(CASE WHEN status = 'APPROVED' AND created_at >= ? AND created_at < ? THEN amount ELSE 0 END), 0) as today_volume_cents
        FROM deposits
        WHERE deleted_at IS NULL
      `)
      .bind(today.startUtcSql, today.endUtcSql)
      .first<{
        pending_count: number;
        approved_count: number;
        approved_volume_cents: number;
        rejected_count: number;
        today_volume_cents: number;
      }>(),
    db
      .prepare(`
        SELECT 
          COUNT(CASE WHEN status = 'PENDING' THEN 1 END) as pending_count,
          COUNT(CASE WHEN status = 'APPROVED' THEN 1 END) as approved_count,
          COALESCE(SUM(CASE WHEN status = 'APPROVED' THEN amount ELSE 0 END), 0) as approved_volume_cents,
          COUNT(CASE WHEN status = 'REJECTED' THEN 1 END) as rejected_count,
          COALESCE(SUM(CASE WHEN status = 'APPROVED' AND created_at >= ? AND created_at < ? THEN amount ELSE 0 END), 0) as today_volume_cents
        FROM withdrawals
        WHERE deleted_at IS NULL
      `)
      .bind(today.startUtcSql, today.endUtcSql)
      .first<{
        pending_count: number;
        approved_count: number;
        approved_volume_cents: number;
        rejected_count: number;
        today_volume_cents: number;
      }>(),
  ]);

  return {
    totalUsers: totalUsers?.c ?? 0,
    todayUsers: todayUsers?.c ?? 0,
    pendingDeposits: depStats?.pending_count ?? 0,
    approvedDepositsCount: depStats?.approved_count ?? 0,
    approvedDepositsVolume: fromCents(depStats?.approved_volume_cents ?? 0),
    rejectedDepositsCount: depStats?.rejected_count ?? 0,
    pendingWithdrawals: wdStats?.pending_count ?? 0,
    approvedWithdrawalsCount: wdStats?.approved_count ?? 0,
    approvedWithdrawalsVolume: fromCents(wdStats?.approved_volume_cents ?? 0),
    rejectedWithdrawalsCount: wdStats?.rejected_count ?? 0,
    todayDepositsVolume: fromCents(depStats?.today_volume_cents ?? 0),
    todayWithdrawalsVolume: fromCents(wdStats?.today_volume_cents ?? 0),
  };
}

export async function getUserReferrals(db: D1Database, userId: number): Promise<ReferralItem[]> {
  const result = await db
    .prepare(`
      SELECT 
        r.referred_id,
        u.username,
        u.first_name,
        r.created_at,
        COUNT(d.id) as deposit_count,
        COALESCE(SUM(CASE WHEN d.status = 'APPROVED' THEN d.amount ELSE 0 END), 0) as total_deposited_cents
      FROM referrals r
      LEFT JOIN users u ON u.user_id = r.referred_id
      LEFT JOIN deposits d ON d.user_id = r.referred_id AND d.deleted_at IS NULL
      WHERE r.referrer_id = ?
      GROUP BY r.referred_id, u.username, u.first_name, r.created_at
      ORDER BY r.created_at DESC
      LIMIT 20
    `)
    .bind(userId)
    .all<any>();

  return (result.results || []).map((r) => ({
    referred_id: r.referred_id,
    username: r.username,
    first_name: r.first_name,
    created_at: r.created_at,
    deposit_count: r.deposit_count,
    total_deposited: fromCents(Number(r.total_deposited_cents)),
  }));
}

export async function getUserReferralSummary(db: D1Database, userId: number) {
  const summary = await db
    .prepare(`
      SELECT 
        COUNT(DISTINCT r.referred_id) as total_referrals,
        COUNT(DISTINCT CASE WHEN d.status = 'APPROVED' THEN r.referred_id END) as active_referrals,
        COALESCE(SUM(CASE WHEN d.status = 'APPROVED' THEN d.amount ELSE 0 END), 0) as total_volume_cents
      FROM referrals r
      LEFT JOIN deposits d ON d.user_id = r.referred_id AND d.deleted_at IS NULL
      WHERE r.referrer_id = ?
    `)
    .bind(userId)
    .first<{
      total_referrals: number;
      active_referrals: number;
      total_volume_cents: number;
    }>();

  return {
    totalReferrals: summary?.total_referrals ?? 0,
    activeReferrals: summary?.active_referrals ?? 0,
    totalVolume: fromCents(summary?.total_volume_cents ?? 0),
  };
}

export async function getTotalUserCount(db: D1Database): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) as c FROM users`).first<{ c: number }>();
  return row?.c ?? 0;
}

export async function getUserIdsPaged(db: D1Database, limit = 500, offset = 0, afterUserId?: number): Promise<number[]> {
  const safeLimit = Math.max(1, Math.min(limit, 1000));
  if (typeof afterUserId === "number" && afterUserId > 0) {
    const result = await db
      .prepare(`SELECT user_id FROM users WHERE user_id > ? ORDER BY user_id ASC LIMIT ?`)
      .bind(afterUserId, safeLimit)
      .all<{ user_id: number }>();
    return (result.results || []).map((r) => r.user_id);
  }
  const safeOffset = Math.max(0, offset);
  const result = await db
    .prepare(`SELECT user_id FROM users ORDER BY user_id ASC LIMIT ? OFFSET ?`)
    .bind(safeLimit, safeOffset)
    .all<{ user_id: number }>();
  return (result.results || []).map((r) => r.user_id);
}

export async function getAllUserIds(db: D1Database) {
  const result = await db.prepare(`SELECT user_id FROM users`).all<{ user_id: number }>();
  return result.results.map((r) => r.user_id);
}

/* ============================================================
 * 🛡️ Security & Fraud Prevention
 * ============================================================ */

/**
 * Count how many deposit/withdrawal requests a user has submitted within the
 * last `windowMinutes`. Used to rate-limit repeated submissions from the same user.
 */
export async function countRecentSubmissions(
  db: D1Database,
  userId: number,
  table: "deposits" | "withdrawals",
  windowMinutes: number = 10
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) as c FROM ${table} WHERE user_id = ? AND deleted_at IS NULL AND created_at >= datetime('now', ?)`
    )
    .bind(userId, `-${windowMinutes} minutes`)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

/**
 * Find prior deposits (submitted by a *different* Telegram user) that reused the exact
 * same Telegram photo file_id. A strong signal of a reused / recycled receipt screenshot.
 */
export async function findDuplicateReceipt(
  db: D1Database,
  photoFileId: string,
  excludeUserId: number
): Promise<DepositRow[]> {
  if (!photoFileId) return [];
  const res = await db
    .prepare(
      `SELECT id, user_id, username, player_id, amount, payment_method, photo_file_id, r2_url, status, created_at
       FROM deposits
       WHERE photo_file_id = ? AND user_id != ? AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 5`
    )
    .bind(photoFileId, excludeUserId)
    .all<any>();
  return (res.results || []).map((r) => mapDepositRow(r)!);
}

/**
 * Check whether a Player ID has previously been used by a *different* Telegram user
 * (across both deposits and withdrawals). Flags possibly shared/stolen player accounts.
 */
export async function getPlayerIdOwners(
  db: D1Database,
  playerId: string,
  excludeUserId: number
): Promise<number[]> {
  const [depRes, wdRes] = await Promise.all([
    db
      .prepare(`SELECT DISTINCT user_id FROM deposits WHERE player_id = ? AND user_id != ? AND deleted_at IS NULL`)
      .bind(playerId, excludeUserId)
      .all<{ user_id: number }>(),
    db
      .prepare(`SELECT DISTINCT user_id FROM withdrawals WHERE player_id = ? AND user_id != ? AND deleted_at IS NULL`)
      .bind(playerId, excludeUserId)
      .all<{ user_id: number }>(),
  ]);
  const ids = new Set<number>();
  (depRes.results || []).forEach((r) => ids.add(r.user_id));
  (wdRes.results || []).forEach((r) => ids.add(r.user_id));
  return Array.from(ids);
}

/**
 * Permanently record an admin approve/reject decision. Unlike the R2 audit logs
 * (30-day retention), rows here are never auto-deleted — a durable compliance trail.
 */
export async function logAdminAction(
  db: D1Database,
  adminId: number,
  adminUsername: string | null,
  action: string,
  targetType: "DEPOSIT" | "WITHDRAWAL",
  targetId: number,
  targetUserId: number | null,
  amountLkr: number | null,
  details: Record<string, any> = {}
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_actions (admin_id, admin_username, action, target_type, target_id, target_user_id, amount, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      adminId,
      adminUsername,
      action,
      targetType,
      targetId,
      targetUserId,
      amountLkr != null ? toCents(amountLkr) : null,
      JSON.stringify(details || {})
    )
    .run();
}

/** Fetch the most recent admin approve/reject actions (for the /auditlog command). */
export async function getRecentAdminActions(db: D1Database, limit: number = 20): Promise<AdminActionRow[]> {
  const res = await db
    .prepare(`SELECT * FROM admin_actions ORDER BY created_at DESC, id DESC LIMIT ?`)
    .bind(limit)
    .all<AdminActionRow>();
  return res.results || [];
}


/* ============================================================
 * Operations dashboard, support, scheduling, and safety
 * ============================================================ */

export async function getDailyFinancialTrends(
  db: D1Database,
  days: number = 7,
  now: Date = new Date()
): Promise<DailyTrendItem[]> {
  const window = getSlPeriodWindow(days, now);
  const offsetExpr = `+${SL_OFFSET_MINUTES} minutes`;

  const depQuery = `
    SELECT 
      date(created_at, ?) as day,
      COUNT(*) as total_count,
      COUNT(CASE WHEN status = 'APPROVED' THEN 1 END) as approved_count,
      COALESCE(SUM(amount), 0) as total_volume_cents,
      COALESCE(SUM(CASE WHEN status = 'APPROVED' THEN amount ELSE 0 END), 0) as approved_volume_cents
    FROM deposits
    WHERE deleted_at IS NULL AND created_at >= ? AND created_at < ?
    GROUP BY date(created_at, ?)
  `;

  const wdQuery = `
    SELECT 
      date(created_at, ?) as day,
      COUNT(*) as total_count,
      COUNT(CASE WHEN status = 'APPROVED' THEN 1 END) as approved_count,
      COALESCE(SUM(amount), 0) as total_volume_cents,
      COALESCE(SUM(CASE WHEN status = 'APPROVED' THEN amount ELSE 0 END), 0) as approved_volume_cents
    FROM withdrawals
    WHERE deleted_at IS NULL AND created_at >= ? AND created_at < ?
    GROUP BY date(created_at, ?)
  `;

  const [depRes, wdRes] = await Promise.all([
    db.prepare(depQuery).bind(offsetExpr, window.startUtcSql, window.endUtcSql, offsetExpr).all<{
      day: string;
      total_count: number;
      approved_count: number;
      total_volume_cents: number;
      approved_volume_cents: number;
    }>(),
    db.prepare(wdQuery).bind(offsetExpr, window.startUtcSql, window.endUtcSql, offsetExpr).all<{
      day: string;
      total_count: number;
      approved_count: number;
      total_volume_cents: number;
      approved_volume_cents: number;
    }>(),
  ]);

  const depMap = new Map<string, {
    total_count: number;
    approved_count: number;
    total_volume_cents: number;
    approved_volume_cents: number;
  }>();
  for (const r of depRes.results || []) {
    if (r?.day) depMap.set(r.day, r);
  }

  const wdMap = new Map<string, {
    total_count: number;
    approved_count: number;
    total_volume_cents: number;
    approved_volume_cents: number;
  }>();
  for (const r of wdRes.results || []) {
    if (r?.day) wdMap.set(r.day, r);
  }

  const trends: DailyTrendItem[] = [];

  for (const bucket of window.buckets) {
    const { dateStr, label } = bucket;

    const dep = depMap.get(dateStr);
    const wd = wdMap.get(dateStr);

    const depVol = fromCents(dep?.total_volume_cents ?? 0);
    const depAppVol = fromCents(dep?.approved_volume_cents ?? 0);
    const wdVol = fromCents(wd?.total_volume_cents ?? 0);
    const wdAppVol = fromCents(wd?.approved_volume_cents ?? 0);

    const depCnt = dep?.total_count ?? 0;
    const depAppCnt = dep?.approved_count ?? 0;
    const wdCnt = wd?.total_count ?? 0;
    const wdAppCnt = wd?.approved_count ?? 0;

    trends.push({
      date: dateStr,
      label,
      depositCount: depCnt,
      depositVolume: depVol,
      approvedDepositCount: depAppCnt,
      approvedDepositVolume: depAppVol,
      withdrawalCount: wdCnt,
      withdrawalVolume: wdVol,
      approvedWithdrawalCount: wdAppCnt,
      approvedWithdrawalVolume: wdAppVol,
      netVolume: Math.round((depAppVol - wdAppVol) * 100) / 100,
      totalTransactions: depCnt + wdCnt,
    });
  }

  return trends;
}

export async function getOperationsDashboard(db: D1Database) {
  const [stats, trends, tips, tickets, alerts, channel] = await Promise.all([
    getStats(db),
    getDailyFinancialTrends(db, 7),
    db.prepare(`SELECT status, COUNT(*) as count, MAX(posted_at) as last_posted_at FROM tip_posts GROUP BY status`).all<any>(),
    db.prepare(`SELECT status, COUNT(*) as count FROM support_tickets GROUP BY status`).all<any>(),
    db.prepare(`SELECT id, alert_type, severity, message, created_at FROM operational_alerts WHERE acknowledged_at IS NULL ORDER BY created_at DESC LIMIT 20`).all<any>(),
    db.prepare(`SELECT id, title, scheduled_for, status, created_at FROM channel_schedule ORDER BY scheduled_for DESC LIMIT 20`).all<any>(),
  ]);
  return {
    stats,
    trends,
    tips: tips.results || [],
    tickets: tickets.results || [],
    alerts: alerts.results || [],
    channelSchedule: channel.results || [],
  };
}

export async function createSupportTicket(
  db: D1Database,
  userId: number,
  subject: string,
  category: "GENERAL" | "DEPOSIT" | "WITHDRAWAL" | "ACCOUNT" | "SAFETY",
  message: string,
): Promise<number> {
  const row = await db.prepare(
    `INSERT INTO support_tickets (user_id, subject, category, message) VALUES (?, ?, ?, ?) RETURNING id`
  ).bind(userId, subject.trim().slice(0, 120), category, message.trim().slice(0, 4000)).first<{ id: number }>();
  return Number(row?.id || 0);
}

export async function getSupportTickets(db: D1Database, status?: "OPEN" | "PENDING" | "CLOSED") {
  const query = status
    ? `SELECT * FROM support_tickets WHERE status = ? ORDER BY updated_at DESC LIMIT 100`
    : `SELECT * FROM support_tickets ORDER BY updated_at DESC LIMIT 100`;
  const result = status ? await db.prepare(query).bind(status).all<any>() : await db.prepare(query).all<any>();
  return result.results || [];
}

export async function updateSupportTicket(
  db: D1Database,
  id: number,
  status: "OPEN" | "PENDING" | "CLOSED",
  adminReply: string | null,
  adminId: number,
) {
  const result = await db.prepare(
    `UPDATE support_tickets SET status = ?, admin_reply = ?, assigned_admin_id = ?, updated_at = datetime('now') WHERE id = ?`
  ).bind(status, adminReply?.trim().slice(0, 4000) || null, adminId, id).run();
  return Boolean(result.success && (result.meta?.changes ?? 1) > 0);
}

export async function createScheduledChannelPost(db: D1Database, input: {
  title: string; body: string; mediaUrl?: string | null; ctaText?: string | null; ctaUrl?: string | null;
  language?: "all" | "si" | "en" | "ta"; scheduledFor: string; createdBy: number;
}) {
  const row = await db.prepare(
    `INSERT INTO channel_schedule (title, body, media_url, cta_text, cta_url, language, scheduled_for, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?) RETURNING id`
  ).bind(input.title.trim().slice(0, 160), input.body.trim().slice(0, 4000), input.mediaUrl || null, input.ctaText || null,
    input.ctaUrl || null, input.language || "all", input.scheduledFor, input.createdBy).first<{ id: number }>();
  return Number(row?.id || 0);
}

export async function getSafetyPreferences(db: D1Database, userId: number) {
  return db.prepare(`SELECT * FROM user_safety_preferences WHERE user_id = ?`).bind(userId).first<any>();
}

export interface SafetyPreferencesPatch {
  ageConfirmed?: boolean;
  ageConfirmedAt?: string | null;
  termsAcceptedAt?: string | null;
  onboardingCompleted?: boolean;
  promotionalMessages?: boolean;
  selfExcluded?: boolean;
  coolingOffUntil?: string | null;
  depositLimitLkr?: number | null;
  notifyTransactions?: boolean;
  notifySupport?: boolean;
  notifySports?: boolean;
}

/**
 * Partial-update safe upsert for user_safety_preferences.
 * Never overwrites omitted fields and keeps promotional_messages default-off (0) for new rows.
 */
export async function upsertSafetyPreferences(db: D1Database, userId: number, input: SafetyPreferencesPatch) {
  const existing = await getSafetyPreferences(db, userId).catch(() => null);
  const ageConfirmed = input.ageConfirmed !== undefined ? (input.ageConfirmed ? 1 : 0) : Number(existing?.age_confirmed ?? 0);
  const promotionalMessages =
    input.promotionalMessages !== undefined ? (input.promotionalMessages ? 1 : 0) : Number(existing?.promotional_messages ?? 0);
  const selfExcluded = input.selfExcluded !== undefined ? (input.selfExcluded ? 1 : 0) : Number(existing?.self_excluded ?? 0);
  const depositLimitLkr =
    input.depositLimitLkr !== undefined ? input.depositLimitLkr : (existing?.deposit_limit_lkr ?? null);
  const onboardingCompleted =
    input.onboardingCompleted !== undefined ? (input.onboardingCompleted ? 1 : 0) : Number(existing?.onboarding_completed ?? 0);
  const ageConfirmedAt =
    input.ageConfirmedAt !== undefined
      ? input.ageConfirmedAt
      : input.ageConfirmed
      ? (existing?.age_confirmed_at ?? new Date().toISOString())
      : (existing?.age_confirmed_at ?? null);
  const termsAcceptedAt =
    input.termsAcceptedAt !== undefined ? input.termsAcceptedAt : (existing?.terms_accepted_at ?? null);
  const coolingOffUntil =
    input.coolingOffUntil !== undefined ? input.coolingOffUntil : (existing?.cooling_off_until ?? null);
  const notifyTransactions =
    input.notifyTransactions !== undefined ? (input.notifyTransactions ? 1 : 0) : Number(existing?.notify_transactions ?? 1);
  const notifySupport =
    input.notifySupport !== undefined ? (input.notifySupport ? 1 : 0) : Number(existing?.notify_support ?? 1);
  const notifySports =
    input.notifySports !== undefined ? (input.notifySports ? 1 : 0) : Number(existing?.notify_sports ?? 0);

  try {
    await db
      .prepare(
        `INSERT INTO user_safety_preferences (
          user_id, age_confirmed, promotional_messages, self_excluded, deposit_limit_lkr,
          onboarding_completed, age_confirmed_at, terms_accepted_at, cooling_off_until,
          notify_transactions, notify_support, notify_sports, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET
          age_confirmed = excluded.age_confirmed,
          promotional_messages = excluded.promotional_messages,
          self_excluded = excluded.self_excluded,
          deposit_limit_lkr = excluded.deposit_limit_lkr,
          onboarding_completed = excluded.onboarding_completed,
          age_confirmed_at = excluded.age_confirmed_at,
          terms_accepted_at = excluded.terms_accepted_at,
          cooling_off_until = excluded.cooling_off_until,
          notify_transactions = excluded.notify_transactions,
          notify_support = excluded.notify_support,
          notify_sports = excluded.notify_sports,
          updated_at = datetime('now')`
      )
      .bind(
        userId,
        ageConfirmed,
        promotionalMessages,
        selfExcluded,
        depositLimitLkr,
        onboardingCompleted,
        ageConfirmedAt,
        termsAcceptedAt,
        coolingOffUntil,
        notifyTransactions,
        notifySupport,
        notifySports
      )
      .run();
  } catch {
    // Graceful fallback if migration 0021 has not yet been applied
    await db
      .prepare(
        `INSERT INTO user_safety_preferences (user_id, age_confirmed, promotional_messages, self_excluded, deposit_limit_lkr)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET age_confirmed=excluded.age_confirmed,
           promotional_messages=excluded.promotional_messages, self_excluded=excluded.self_excluded,
           deposit_limit_lkr=excluded.deposit_limit_lkr, updated_at=datetime('now')`
      )
      .bind(userId, ageConfirmed, promotionalMessages, selfExcluded, depositLimitLkr)
      .run();
  }
}

export async function isUserRestrictedFromDeposits(
  db: D1Database,
  userId: number,
  now = new Date()
): Promise<{ restricted: boolean; reason?: "self_excluded" | "cooling_off" | "lookup_unavailable"; until?: string | null }> {
  let prefs: Record<string, any> | null;
  try {
    prefs = await getSafetyPreferences(db, userId);
  } catch {
    // Fail closed: never allow deposits when safety preferences cannot be verified.
    return { restricted: true, reason: "lookup_unavailable", until: null };
  }
  if (!prefs) return { restricted: false };
  if (Number(prefs.self_excluded || 0) === 1) {
    return { restricted: true, reason: "self_excluded", until: null };
  }
  if (prefs.cooling_off_until) {
    const untilMs = Date.parse(String(prefs.cooling_off_until));
    if (Number.isFinite(untilMs) && untilMs > now.getTime()) {
      return { restricted: true, reason: "cooling_off", until: String(prefs.cooling_off_until) };
    }
  }
  return { restricted: false };
}

export async function checkPersonalDepositLimit(
  db: D1Database,
  userId: number,
  amountLkr: number
): Promise<{ exceeded: boolean; limitLkr: number | null; unavailable?: boolean }> {
  let prefs: Record<string, any> | null;
  try {
    prefs = await getSafetyPreferences(db, userId);
  } catch {
    // Fail closed: block deposit submission when personal limit lookup fails.
    return { exceeded: true, limitLkr: null, unavailable: true };
  }
  const rawLimit = prefs?.deposit_limit_lkr;
  const limitLkr = rawLimit != null ? Number(rawLimit) : null;
  if (limitLkr != null && Number.isFinite(limitLkr) && limitLkr > 0 && amountLkr > limitLkr) {
    return { exceeded: true, limitLkr };
  }
  return { exceeded: false, limitLkr };
}

export async function createOperationalAlert(db: D1Database, alertType: string, severity: "INFO" | "WARNING" | "CRITICAL", message: string) {
  await db.prepare(`INSERT INTO operational_alerts (alert_type, severity, message) VALUES (?, ?, ?)`).bind(alertType, severity, message.slice(0, 1000)).run();
}

/* ============================================================
 * Attribution & analytics event persistence (P1)
 * ============================================================ */

export async function recordAnalyticsEvent(
  db: D1Database,
  event: import("./types").AnalyticsEventInput
): Promise<number> {
  const insertStmt = db
    .prepare(
      `INSERT INTO analytics_events (
        event_name, session_id, source, campaign, sub_id,
        landing_path, language, telegram_payload, user_id,
        details, ip_hash, user_agent
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      event.eventName,
      event.sessionId ?? null,
      event.source ?? null,
      event.campaign ?? null,
      event.subId ?? null,
      event.landingPath ?? null,
      event.language ?? "si",
      event.telegramPayload ?? null,
      event.userId ?? null,
      event.details ?? null,
      event.ipHash ?? null,
      event.userAgent ?? null
    );

  const res = await insertStmt.run();
  return Number(res?.meta?.last_row_id) || 0;
}

export async function getAttributionFunnelStats(
  db: D1Database,
  days: number = 7
): Promise<import("./types").AttributionFunnelStats> {
  const safeDays = Math.max(1, Math.min(days, 90));

  const [ctaRes, botRes, regRes, usersRes, depRes, sourceRes] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as count FROM analytics_events WHERE event_name = 'cta_click' AND created_at >= datetime('now', '-' || ? || ' days')`).bind(safeDays).first<{ count: number }>(),
    db.prepare(`SELECT COUNT(*) as count FROM analytics_events WHERE event_name = 'bot_start' AND created_at >= datetime('now', '-' || ? || ' days')`).bind(safeDays).first<{ count: number }>(),
    db.prepare(`SELECT COUNT(*) as count FROM analytics_events WHERE event_name = 'registration_view' AND created_at >= datetime('now', '-' || ? || ' days')`).bind(safeDays).first<{ count: number }>(),
    db.prepare(`SELECT COUNT(*) as count FROM users WHERE created_at >= datetime('now', '-' || ? || ' days')`).bind(safeDays).first<{ count: number }>(),
    db.prepare(`SELECT COUNT(*) as count FROM deposits WHERE created_at >= datetime('now', '-' || ? || ' days') AND deleted_at IS NULL`).bind(safeDays).first<{ count: number }>(),
    db.prepare(`SELECT COALESCE(source, 'direct') as source, COUNT(*) as count FROM analytics_events WHERE created_at >= datetime('now', '-' || ? || ' days') GROUP BY COALESCE(source, 'direct') ORDER BY count DESC LIMIT 10`).bind(safeDays).all<{ source: string; count: number }>(),
  ]);

  return {
    ctaClicks: Number(ctaRes?.count) || 0,
    botStarts: Number(botRes?.count) || 0,
    registrationViews: Number(regRes?.count) || 0,
    newUsers: Number(usersRes?.count) || 0,
    depositsCount: Number(depRes?.count) || 0,
    bySource: sourceRes?.results || [],
  };
}


/* ============================================================
 * Telegram channel membership analytics
 * ============================================================ */

export async function recordChannelMemberUpdate(
  database: D1Database,
  input: {
    updateId: number; chatId: string; userId: number; username?: string | null;
    isMember: boolean; inviteLink?: string | null; occurredAt?: number;
  }
): Promise<boolean> {
  const invite = input.inviteLink
    ? await database.prepare("SELECT source, campaign FROM tracked_channel_invites WHERE invite_link = ?").bind(input.inviteLink).first<{ source: string; campaign: string | null }>()
    : null;
  const eventType = input.isMember ? "join" : "leave";
  const occurredAt = new Date((input.occurredAt || Math.floor(Date.now() / 1000)) * 1000).toISOString().replace("T", " ").slice(0, 19);
  const inserted = await database.prepare(
    `INSERT OR IGNORE INTO channel_member_events
      (update_id, chat_id, user_id, username, event_type, source, campaign, invite_link, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(input.updateId, input.chatId, input.userId, input.username || null, eventType,
    invite?.source || (input.inviteLink ? "untracked_invite" : "direct"),
    invite?.campaign || null, input.inviteLink || null, occurredAt).run();
  if (Number(inserted?.meta?.changes || 0) === 0) return false;

  await database.prepare(
    `INSERT INTO channel_member_state (chat_id, user_id, username, is_member, joined_at, left_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(chat_id, user_id) DO UPDATE SET
       username = excluded.username,
       is_member = excluded.is_member,
       joined_at = CASE WHEN excluded.is_member = 1 THEN excluded.joined_at ELSE channel_member_state.joined_at END,
       left_at = CASE WHEN excluded.is_member = 0 THEN excluded.left_at ELSE channel_member_state.left_at END,
       updated_at = datetime('now')`
  ).bind(input.chatId, input.userId, input.username || null, input.isMember ? 1 : 0,
    input.isMember ? occurredAt : null, input.isMember ? null : occurredAt).run();
  return true;
}

export async function getChannelGrowthAnalytics(database: D1Database, days = 30) {
  const safeDays = Math.max(1, Math.min(Math.floor(days), 90));
  const [members, joins, leaves, daily, sources, invites] = await Promise.all([
    database.prepare("SELECT COUNT(*) AS count FROM channel_member_state WHERE is_member = 1").first<{ count: number }>(),
    database.prepare("SELECT COUNT(*) AS count FROM channel_member_events WHERE event_type = 'join' AND occurred_at >= datetime('now', '-' || ? || ' days')").bind(safeDays).first<{ count: number }>(),
    database.prepare("SELECT COUNT(*) AS count FROM channel_member_events WHERE event_type = 'leave' AND occurred_at >= datetime('now', '-' || ? || ' days')").bind(safeDays).first<{ count: number }>(),
    database.prepare(`SELECT date(occurred_at) AS date,
      SUM(CASE WHEN event_type = 'join' THEN 1 ELSE 0 END) AS joins,
      SUM(CASE WHEN event_type = 'leave' THEN 1 ELSE 0 END) AS leaves
      FROM channel_member_events WHERE occurred_at >= datetime('now', '-' || ? || ' days')
      GROUP BY date(occurred_at) ORDER BY date ASC`).bind(safeDays).all<{ date: string; joins: number; leaves: number }>(),
    database.prepare(`SELECT COALESCE(source, 'direct') AS source, COALESCE(campaign, '') AS campaign,
      SUM(CASE WHEN event_type = 'join' THEN 1 ELSE 0 END) AS joins,
      SUM(CASE WHEN event_type = 'leave' THEN 1 ELSE 0 END) AS leaves
      FROM channel_member_events WHERE occurred_at >= datetime('now', '-' || ? || ' days')
      GROUP BY source, campaign ORDER BY joins DESC LIMIT 20`).bind(safeDays).all<{ source: string; campaign: string; joins: number; leaves: number }>(),
    database.prepare("SELECT id, title, source, campaign, invite_link, created_at FROM tracked_channel_invites ORDER BY id DESC LIMIT 20").all<any>(),
  ]);
  return {
    trackedMembers: Number(members?.count) || 0,
    joins: Number(joins?.count) || 0,
    leaves: Number(leaves?.count) || 0,
    netGrowth: (Number(joins?.count) || 0) - (Number(leaves?.count) || 0),
    daily: daily.results || [],
    bySource: sources.results || [],
    invites: invites.results || [],
    days: safeDays,
  };
}

export async function saveTrackedChannelInvite(
  database: D1Database,
  input: { chatId: string; inviteLink: string; title: string; source: string; campaign?: string | null }
) {
  await database.prepare(
    "INSERT INTO tracked_channel_invites (chat_id, invite_link, title, source, campaign) VALUES (?, ?, ?, ?, ?)"
  ).bind(input.chatId, input.inviteLink, input.title, input.source, input.campaign || null).run();
}

/**
 * Atomically claims a Telegram update_id with PROCESSING/COMPLETED/FAILED recovery semantics.
 * - First delivery inserts status='PROCESSING' with a 60s lease.
 * - Duplicate delivery while COMPLETED or actively PROCESSING returns false.
 * - Retried delivery after FAILED or an expired PROCESSING lease is safely reclaimed.
 */
export async function claimTelegramUpdate(database: D1Database, updateId: number): Promise<boolean> {
  if (!Number.isFinite(updateId)) return true;
  try {
    const inserted = await database
      .prepare(
        `INSERT OR IGNORE INTO processed_telegram_updates (update_id, status, lease_expires_at)
         VALUES (?, 'PROCESSING', datetime('now', '+60 seconds'))`
      )
      .bind(updateId)
      .run();
    if (Number(inserted?.meta?.changes ?? 0) > 0) return true;

    const reclaimed = await database
      .prepare(
        `UPDATE processed_telegram_updates
         SET status = 'PROCESSING',
             lease_expires_at = datetime('now', '+60 seconds'),
             error = NULL,
             processed_at = CURRENT_TIMESTAMP
         WHERE update_id = ?
           AND (
             status = 'FAILED'
             OR (status = 'PROCESSING' AND lease_expires_at IS NOT NULL AND lease_expires_at <= datetime('now'))
           )`
      )
      .bind(updateId)
      .run();
    return Number(reclaimed?.meta?.changes ?? 0) > 0;
  } catch {
    // Graceful fallback if migration 0021 columns do not yet exist
    const res = await database
      .prepare("INSERT OR IGNORE INTO processed_telegram_updates (update_id) VALUES (?)")
      .bind(updateId)
      .run();
    return Number(res?.meta?.changes ?? 1) > 0;
  }
}

export async function completeTelegramUpdate(database: D1Database, updateId: number): Promise<void> {
  if (!Number.isFinite(updateId)) return;
  await database
    .prepare(
      `UPDATE processed_telegram_updates
       SET status = 'COMPLETED', lease_expires_at = NULL, error = NULL
       WHERE update_id = ?`
    )
    .bind(updateId)
    .run()
    .catch(() => {});
}

export async function failTelegramUpdate(database: D1Database, updateId: number, errorMessage: string): Promise<void> {
  if (!Number.isFinite(updateId)) return;
  await database
    .prepare(
      `UPDATE processed_telegram_updates
       SET status = 'FAILED', lease_expires_at = NULL, error = ?
       WHERE update_id = ?`
    )
    .bind(String(errorMessage || "handler_error").slice(0, 300), updateId)
    .run()
    .catch(() => {});
}

export async function cleanupOldProcessedUpdates(database: D1Database, maxAgeDays = 7): Promise<number> {
  const safeDays = Math.max(1, Math.min(Math.floor(maxAgeDays), 90));
  const res = await database
    .prepare("DELETE FROM processed_telegram_updates WHERE processed_at < datetime('now', '-' || ? || ' days')")
    .bind(safeDays)
    .run();
  return Number(res?.meta?.changes || 0);
}

/* ============================================================
 * Transaction Tracker, Admin Pagination & Rejection Reasons
 * ============================================================ */

export async function setTransactionRejectionReason(
  database: D1Database,
  kind: "DEPOSIT" | "WITHDRAWAL",
  id: number,
  reason: string
): Promise<void> {
  const table = kind === "DEPOSIT" ? "deposits" : "withdrawals";
  await database
    .prepare(`UPDATE ${table} SET rejection_reason = ? WHERE id = ?`)
    .bind(reason.trim().slice(0, 300), id)
    .run()
    .catch(() => {});
}

export async function getUserTransactionForTracking(
  database: D1Database,
  userId: number,
  txId: number,
  preferredKind?: "DEPOSIT" | "WITHDRAWAL"
): Promise<{ kind: "DEPOSIT" | "WITHDRAWAL"; row: any } | null> {
  if (preferredKind === "DEPOSIT") {
    const dep = await database
      .prepare(`SELECT * FROM deposits WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
      .bind(txId, userId)
      .first<any>();
    return dep ? { kind: "DEPOSIT", row: mapDepositRow(dep) } : null;
  }
  if (preferredKind === "WITHDRAWAL") {
    const wd = await database
      .prepare(`SELECT * FROM withdrawals WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
      .bind(txId, userId)
      .first<any>();
    return wd ? { kind: "WITHDRAWAL", row: mapWithdrawalRow(wd) } : null;
  }
  const [dep, wd] = await Promise.all([
    database
      .prepare(`SELECT * FROM deposits WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
      .bind(txId, userId)
      .first<any>(),
    database
      .prepare(`SELECT * FROM withdrawals WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
      .bind(txId, userId)
      .first<any>(),
  ]);
  if (dep) return { kind: "DEPOSIT", row: mapDepositRow(dep) };
  if (wd) return { kind: "WITHDRAWAL", row: mapWithdrawalRow(wd) };
  return null;
}

export async function getTransactionsFiltered(
  database: D1Database,
  kind: "DEPOSIT" | "WITHDRAWAL",
  options: { status?: "ALL" | "PENDING" | "APPROVED" | "REJECTED"; query?: string; limit?: number; offset?: number } = {}
): Promise<{ rows: any[]; total: number }> {
  const table = kind === "DEPOSIT" ? "deposits" : "withdrawals";
  const limit = Math.max(1, Math.min(options.limit ?? 5, 25));
  const offset = Math.max(0, options.offset ?? 0);
  const where: string[] = ["deleted_at IS NULL"];
  const params: unknown[] = [];

  if (options.status && options.status !== "ALL") {
    where.push("status = ?");
    params.push(options.status);
  }
  const q = (options.query || "").trim();
  if (q) {
    if (/^\d+$/.test(q)) {
      where.push("(id = ? OR user_id = ? OR player_id LIKE ?)");
      params.push(Number(q), Number(q), `%${q}%`);
    } else {
      where.push("(LOWER(COALESCE(username, '')) LIKE ? OR LOWER(COALESCE(player_id, '')) LIKE ?)");
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like);
    }
  }

  const whereSql = where.join(" AND ");
  const [countRow, listRes] = await Promise.all([
    database.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE ${whereSql}`).bind(...params).first<{ count: number }>(),
    database
      .prepare(`SELECT * FROM ${table} WHERE ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
      .bind(...params, limit, offset)
      .all<any>(),
  ]);

  const mapper = kind === "DEPOSIT" ? mapDepositRow : mapWithdrawalRow;
  return {
    rows: (listRes.results || []).map((r) => mapper(r)!),
    total: Number(countRow?.count || 0),
  };
}

/* ============================================================
 * Two-Way Support Ticket Threads
 * ============================================================ */

export async function getSupportTicketById(database: D1Database, id: number): Promise<any | null> {
  return database.prepare(`SELECT * FROM support_tickets WHERE id = ?`).bind(id).first<any>();
}

export async function getUserSupportTickets(database: D1Database, userId: number, limit = 10): Promise<any[]> {
  const res = await database
    .prepare(`SELECT * FROM support_tickets WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT ?`)
    .bind(userId, Math.max(1, Math.min(limit, 30)))
    .all<any>();
  return res.results || [];
}

export async function addSupportTicketMessage(
  database: D1Database,
  ticketId: number,
  senderRole: "USER" | "ADMIN",
  senderId: number,
  message: string,
  attachmentR2Url: string | null = null,
  nextStatusOverride?: "OPEN" | "PENDING" | "CLOSED"
): Promise<void> {
  const cleanMsg = message.trim().slice(0, 4000);
  await database
    .prepare(
      `INSERT INTO support_ticket_messages (ticket_id, sender_role, sender_id, message, attachment_r2_url)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(ticketId, senderRole, senderId, cleanMsg, attachmentR2Url)
    .run();
  const nextStatus = nextStatusOverride ?? (senderRole === "ADMIN" ? "PENDING" : "OPEN");
  await database
    .prepare(
      `UPDATE support_tickets
       SET status = ?,
           closed_at = CASE WHEN ? = 'CLOSED' THEN datetime('now') ELSE NULL END,
           admin_reply = CASE WHEN ? = 'ADMIN' THEN ? ELSE admin_reply END,
           assigned_admin_id = CASE WHEN ? = 'ADMIN' THEN ? ELSE assigned_admin_id END,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(nextStatus, nextStatus, senderRole, cleanMsg, senderRole, senderId, ticketId)
    .run();
}

export async function getSupportTicketMessages(database: D1Database, ticketId: number, limit = 20): Promise<any[]> {
  const res = await database
    .prepare(
      `SELECT * FROM support_ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC, id ASC LIMIT ?`
    )
    .bind(ticketId, Math.max(1, Math.min(limit, 50)))
    .all<any>();
  return res.results || [];
}

export async function setSupportTicketStatus(
  database: D1Database,
  ticketId: number,
  status: "OPEN" | "PENDING" | "CLOSED"
): Promise<boolean> {
  try {
    const res = await database
      .prepare(
        `UPDATE support_tickets
         SET status = ?, closed_at = CASE WHEN ? = 'CLOSED' THEN datetime('now') ELSE NULL END, updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(status, status, ticketId)
      .run();
    return Boolean(res.success && (res.meta?.changes ?? 1) > 0);
  } catch {
    const res = await database
      .prepare(`UPDATE support_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(status, ticketId)
      .run();
    return Boolean(res.success && (res.meta?.changes ?? 1) > 0);
  }
}

/* ============================================================
 * Persistent Notification Delivery Retry Queue
 * ============================================================ */

export async function enqueueNotificationDelivery(
  database: D1Database,
  input: {
    userId: number;
    category: "TRANSACTION" | "SUPPORT" | "SPORTS" | "SYSTEM";
    referenceType?: string;
    referenceId?: number;
    payloadHtml: string;
    lastError?: string;
    retryAfterSec?: number;
  }
): Promise<number> {
  const delaySec = Math.max(15, Math.min(input.retryAfterSec ?? 60, 3600));
  try {
    const row = await database
      .prepare(
        `INSERT INTO notification_deliveries (
          user_id, category, reference_type, reference_id, payload_html, status, attempts, next_retry_at, last_error
        ) VALUES (?, ?, ?, ?, ?, 'FAILED', 1, datetime('now', '+' || ? || ' seconds'), ?)
        RETURNING id`
      )
      .bind(
        input.userId,
        input.category,
        input.referenceType ?? null,
        input.referenceId ?? null,
        input.payloadHtml.slice(0, 4096),
        delaySec,
        (input.lastError || "delivery_failed").slice(0, 300)
      )
      .first<{ id: number }>();
    return Number(row?.id || 0);
  } catch {
    return 0;
  }
}

export async function getPendingNotificationDeliveries(database: D1Database, limit = 15): Promise<any[]> {
  try {
    const res = await database
      .prepare(
        `SELECT * FROM notification_deliveries
         WHERE status IN ('PENDING', 'FAILED')
           AND attempts < 5
           AND (next_retry_at IS NULL OR datetime(next_retry_at) <= datetime('now'))
         ORDER BY created_at ASC
         LIMIT ?`
      )
      .bind(Math.max(1, Math.min(limit, 50)))
      .all<any>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function markNotificationDeliveryResult(
  database: D1Database,
  id: number,
  status: "SENT" | "FAILED" | "BLOCKED",
  errorMessage?: string | null,
  retryAfterSec?: number
): Promise<void> {
  const delaySec = Math.max(30, Math.min(retryAfterSec ?? 300, 3600));
  await database
    .prepare(
      `UPDATE notification_deliveries
       SET status = ?,
           attempts = attempts + 1,
           last_error = ?,
           next_retry_at = CASE WHEN ? = 'FAILED' THEN datetime('now', '+' || ? || ' seconds') ELSE NULL END,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(status, errorMessage ? errorMessage.slice(0, 300) : null, status, delaySec, id)
    .run()
    .catch(() => {});
}

export async function getOperationalQueueCounts(database: D1Database): Promise<{
  openTickets: number;
  failedNotifications: number;
  pendingBroadcastJobs: number;
}> {
  const [tickets, notifs, broadcasts] = await Promise.all([
    database.prepare(`SELECT COUNT(*) AS count FROM support_tickets WHERE status IN ('OPEN', 'PENDING')`).first<{ count: number }>().catch(() => ({ count: 0 })),
    database.prepare(`SELECT COUNT(*) AS count FROM notification_deliveries WHERE status IN ('PENDING', 'FAILED') AND attempts < 5`).first<{ count: number }>().catch(() => ({ count: 0 })),
    database.prepare(`SELECT COUNT(*) AS count FROM broadcast_jobs WHERE status IN ('QUEUED', 'PROCESSING')`).first<{ count: number }>().catch(() => ({ count: 0 })),
  ]);
  return {
    openTickets: Number(tickets?.count || 0),
    failedNotifications: Number(notifs?.count || 0),
    pendingBroadcastJobs: Number(broadcasts?.count || 0),
  };
}

/* ============================================================
 * Durable D1 Broadcast System 2.0
 * ============================================================ */

export async function getEligibleBroadcastUserIds(
  database: D1Database,
  category: "PROMOTIONAL" | "SERVICE" | "SPORTS"
): Promise<{ eligible: number[]; skipped: number }> {
  const allUsers = (
    await database.prepare(`SELECT user_id FROM users ORDER BY user_id ASC`).all<{ user_id: number }>()
  ).results || [];

  const prefMap = new Map<number, any>();
  try {
    const prefs = (
      await database.prepare(`SELECT * FROM user_safety_preferences`).all<any>()
    ).results || [];
    for (const p of prefs) prefMap.set(Number(p.user_id), p);
  } catch {
    // fallback if table empty
  }

  const eligible: number[] = [];
  let skipped = 0;

  for (const u of allUsers) {
    const uid = Number(u.user_id);
    const pref = prefMap.get(uid);
    const isSelfExcluded = Number(pref?.self_excluded || 0) === 1;
    if (category === "PROMOTIONAL") {
      // Promotional broadcasts require explicit opt-in (promotional_messages = 1) and must never go to self-excluded users.
      if (isSelfExcluded || Number(pref?.promotional_messages ?? 0) !== 1) {
        skipped++;
        continue;
      }
    } else if (category === "SPORTS") {
      if (isSelfExcluded || Number(pref?.notify_sports ?? 0) !== 1) {
        skipped++;
        continue;
      }
    }
    eligible.push(uid);
  }

  return { eligible, skipped };
}

export async function createBroadcastJob(
  database: D1Database,
  input: {
    title: string;
    messageHtml: string;
    category: "PROMOTIONAL" | "SERVICE" | "SPORTS";
    createdBy: number;
  }
): Promise<{ jobId: number; totalRecipients: number; skippedCount: number }> {
  const { eligible, skipped } = await getEligibleBroadcastUserIds(database, input.category);
  const initialStatus = eligible.length === 0 ? "COMPLETED" : "QUEUED";

  const jobRow = await database
    .prepare(
      `INSERT INTO broadcast_jobs (title, message_html, category, status, total_recipients, skipped_count, created_by, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'COMPLETED' THEN datetime('now') ELSE NULL END)
       RETURNING id`
    )
    .bind(
      input.title.trim().slice(0, 120),
      input.messageHtml.slice(0, 4096),
      input.category,
      initialStatus,
      eligible.length,
      skipped,
      input.createdBy,
      initialStatus
    )
    .first<{ id: number }>();

  const jobId = Number(jobRow?.id || 0);
  if (jobId > 0 && eligible.length > 0) {
    const BATCH = 50;
    for (let i = 0; i < eligible.length; i += BATCH) {
      const slice = eligible.slice(i, i + BATCH);
      const stmts = slice.map((uid) =>
        database
          .prepare(`INSERT OR IGNORE INTO broadcast_deliveries (job_id, user_id, status) VALUES (?, ?, 'PENDING')`)
          .bind(jobId, uid)
      );
      if (typeof database.batch === "function") {
        await database.batch(stmts);
      } else {
        for (const s of stmts) await s.run();
      }
    }
  }

  return { jobId, totalRecipients: eligible.length, skippedCount: skipped };
}

export async function getBroadcastJob(database: D1Database, jobId: number): Promise<any | null> {
  return database.prepare(`SELECT * FROM broadcast_jobs WHERE id = ?`).bind(jobId).first<any>();
}

export async function listBroadcastJobs(database: D1Database, limit = 10): Promise<any[]> {
  try {
    const res = await database
      .prepare(`SELECT * FROM broadcast_jobs ORDER BY id DESC LIMIT ?`)
      .bind(Math.max(1, Math.min(limit, 30)))
      .all<any>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function updateBroadcastJobStatus(
  database: D1Database,
  jobId: number,
  status: "QUEUED" | "PROCESSING" | "PAUSED" | "COMPLETED" | "CANCELLED"
): Promise<boolean> {
  const res = await database
    .prepare(
      `UPDATE broadcast_jobs
       SET status = ?,
           completed_at = CASE WHEN ? IN ('COMPLETED', 'CANCELLED') THEN COALESCE(completed_at, datetime('now')) ELSE completed_at END,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(status, status, jobId)
    .run();
  return Boolean(res.success && (res.meta?.changes ?? 0) > 0);
}

export async function refreshBroadcastJobCounts(database: D1Database, jobId: number): Promise<any | null> {
  const counts = await database
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'SENT' THEN 1 ELSE 0 END) AS sent_count,
        SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed_count,
        SUM(CASE WHEN status = 'BLOCKED' THEN 1 ELSE 0 END) AS blocked_count,
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending_count,
        SUM(CASE WHEN status = 'FAILED' AND attempts < 3 THEN 1 ELSE 0 END) AS retryable_count
       FROM broadcast_deliveries
       WHERE job_id = ?`
    )
    .bind(jobId)
    .first<any>();

  const sent = Number(counts?.sent_count || 0);
  const failed = Number(counts?.failed_count || 0);
  const blocked = Number(counts?.blocked_count || 0);
  const remaining = Number(counts?.pending_count || 0) + Number(counts?.retryable_count || 0);

  await database
    .prepare(
      `UPDATE broadcast_jobs
       SET sent_count = ?, failed_count = ?, blocked_count = ?,
           status = CASE WHEN status IN ('QUEUED', 'PROCESSING') AND ? = 0 THEN 'COMPLETED' ELSE status END,
           completed_at = CASE WHEN status IN ('QUEUED', 'PROCESSING') AND ? = 0 THEN datetime('now') ELSE completed_at END,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(sent, failed, blocked, remaining, remaining, jobId)
    .run();

  return getBroadcastJob(database, jobId);
}
