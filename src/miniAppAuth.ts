/**
 * Telegram Mini App authentication (initData HMAC-SHA256 verification)
 * and dedicated Mini App security headers.
 */
import { constantTimeEqual } from "./config";
import { securityHeaders } from "./security";

export interface TelegramMiniAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export type InitDataErrorCode =
  | "MISSING_INIT_DATA"
  | "AUTH_UNAVAILABLE"
  | "MALFORMED"
  | "INVALID_SIGNATURE"
  | "SESSION_EXPIRED";

export type InitDataVerificationResult =
  | {
      ok: true;
      user: TelegramMiniAppUser;
      authDate: number;
      startParam: string | null;
    }
  | {
      ok: false;
      code: InitDataErrorCode;
      error: string;
    };

const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60; // 24 hours
const MAX_FUTURE_SKEW_SECONDS = 300; // 5 minutes
const MAX_INIT_DATA_BYTES = 4096;

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

async function hmacSha256Raw(keyBytes: Uint8Array<ArrayBuffer> | ArrayBuffer, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
}

/**
 * Verifies Telegram WebApp `initData` per official Telegram documentation:
 * 1. secret_key = HMAC-SHA256("WebAppData", botToken)
 * 2. expected   = hex(HMAC-SHA256(secret_key, sorted_data_check_string))
 * 3. constant-time compare with `hash` + verify `auth_date` freshness
 */
export async function verifyTelegramInitData(
  initData: string,
  botToken: string,
  options: { nowSeconds?: number; maxAgeSeconds?: number } = {}
): Promise<InitDataVerificationResult> {
  const raw = (initData || "").trim();
  const token = (botToken || "").trim();
  if (!raw) return { ok: false, code: "MISSING_INIT_DATA", error: "Missing Telegram initData" };
  if (new TextEncoder().encode(raw).byteLength > MAX_INIT_DATA_BYTES) {
    return { ok: false, code: "MALFORMED", error: "initData exceeds maximum size" };
  }
  if (!token) return { ok: false, code: "AUTH_UNAVAILABLE", error: "Bot authentication unavailable" };

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { ok: false, code: "MALFORMED", error: "Malformed initData" };
  }

  const hash = (params.get("hash") || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) {
    return { ok: false, code: "INVALID_SIGNATURE", error: "Invalid initData signature format" };
  }

  const authDateRaw = (params.get("auth_date") || "").trim();
  if (!/^\d{1,12}$/.test(authDateRaw)) {
    return { ok: false, code: "MALFORMED", error: "Invalid auth_date" };
  }
  const authDate = Number.parseInt(authDateRaw, 10);
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAgeSeconds = options.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;

  if (!Number.isSafeInteger(authDate) || authDate <= 0) {
    return { ok: false, code: "MALFORMED", error: "Invalid auth_date" };
  }
  if (authDate > nowSeconds + MAX_FUTURE_SKEW_SECONDS) {
    return { ok: false, code: "MALFORMED", error: "Future auth_date rejected" };
  }
  if (nowSeconds - authDate > maxAgeSeconds) {
    return {
      ok: false,
      code: "SESSION_EXPIRED",
      error: "Session expired. Please reopen the Mini App from Telegram.",
    };
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === "hash") continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secretKeyBuf = await hmacSha256Raw(new TextEncoder().encode("WebAppData"), token);
  const computedBuf = await hmacSha256Raw(new Uint8Array(secretKeyBuf), dataCheckString);
  const computedHex = toHex(computedBuf);

  if (!constantTimeEqual(computedHex, hash)) {
    return { ok: false, code: "INVALID_SIGNATURE", error: "Invalid initData signature" };
  }

  const userRaw = params.get("user");
  if (!userRaw) {
    return { ok: false, code: "MALFORMED", error: "Missing Telegram user payload" };
  }

  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(userRaw);
  } catch {
    return { ok: false, code: "MALFORMED", error: "Malformed user payload" };
  }

  if (!parsedUser || typeof parsedUser !== "object" || Array.isArray(parsedUser)) {
    return { ok: false, code: "MALFORMED", error: "Invalid user payload" };
  }

  const candidate = parsedUser as Record<string, unknown>;
  const userId = Number(candidate.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return { ok: false, code: "MALFORMED", error: "Invalid Telegram user ID" };
  }

  const user: TelegramMiniAppUser = {
    id: userId,
    first_name: typeof candidate.first_name === "string" ? candidate.first_name.slice(0, 128) : undefined,
    last_name: typeof candidate.last_name === "string" ? candidate.last_name.slice(0, 128) : undefined,
    username: typeof candidate.username === "string" ? candidate.username.slice(0, 64) : undefined,
    language_code: typeof candidate.language_code === "string" ? candidate.language_code.slice(0, 16) : undefined,
  };

  return {
    ok: true,
    user,
    authDate,
    startParam: params.get("start_param"),
  };
}

/**
 * Helper to create a valid initData string (used in unit/integration tests).
 */
export async function signTelegramInitDataForTest(
  fields: Record<string, string>,
  botToken: string
): Promise<string> {
  const params = new URLSearchParams(fields);
  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === "hash") continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join("\n");
  const secretKeyBuf = await hmacSha256Raw(new TextEncoder().encode("WebAppData"), botToken);
  const computedBuf = await hmacSha256Raw(new Uint8Array(secretKeyBuf), dataCheckString);
  params.set("hash", toHex(computedBuf));
  return params.toString();
}

/**
 * Dedicated security headers for the `/miniapp` HTML page.
 * Allows embedding inside Telegram Web/Desktop/Mobile WebViews while
 * maintaining strict nonce-based script/style CSP.
 */
export function miniAppPageSecurityHeaders(nonce: string, isHttps = true): Record<string, string> {
  const base = { ...securityHeaders() };
  delete base["X-Frame-Options"];
  base["Cache-Control"] = "private, no-store, max-age=0, must-revalidate";
  base["Referrer-Policy"] = "strict-origin-when-cross-origin";
  base["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups";
  base["Content-Security-Policy"] =
    "default-src 'none'; " +
    `script-src 'nonce-${nonce}' https://telegram.org; ` +
    `style-src 'nonce-${nonce}'; ` +
    "img-src 'self' data: https:; " +
    "font-src 'self' data:; " +
    "connect-src 'self'; " +
    "manifest-src 'self'; " +
    "frame-src 'none'; " +
    "worker-src 'none'; " +
    "base-uri 'none'; " +
    "object-src 'none'; " +
    (isHttps ? "upgrade-insecure-requests; " : "") +
    "form-action 'none'; " +
    "frame-ancestors https://web.telegram.org https://webk.telegram.org https://webz.telegram.org";
  return base;
}
