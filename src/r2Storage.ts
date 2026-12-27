/**
 * Unified R2 storage module.
 *
 * Priority 1: native Cloudflare R2 binding (env.CHAT_MEDIA) - works inside a
 *             Worker with zero credentials and zero extra bundle weight.
 * Priority 2: S3 API via @aws-sdk/client-s3 - used only when running outside
 *             Cloudflare (Node / Termux / VPS) where no binding exists.
 *
 * The AWS SDK is imported lazily so that a Worker deployment never has to
 * evaluate it (it is Node-oriented and adds ~1 MB to the bundle).
 */
import type { Env, R2BucketBinding, R2ObjectSummary } from "./types";
import { getLastCleanupResult } from "./logCleanup";
import { formatBytes } from "./utils";

export { formatBytes };

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const TELEGRAM_REQUEST_TIMEOUT_MS = 15_000;

let cachedClient: any = null;
let lastAccountId = "";

export function hasR2Binding(env: Env): boolean {
  return Boolean(env.CHAT_MEDIA && typeof env.CHAT_MEDIA.put === "function");
}

export function getBucket(env: Env): R2BucketBinding | null {
  return hasR2Binding(env) ? (env.CHAT_MEDIA as R2BucketBinding) : null;
}

export function hasS3Credentials(env: Env): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      env.R2_BUCKET_NAME
  );
}

export function isR2Configured(env: Env): boolean {
  return hasR2Binding(env) || hasS3Credentials(env);
}

export function getBucketName(env: Env): string {
  return env.R2_BUCKET_NAME || env.R2_BUCKET_NAME_BINDING || "chat-media";
}

async function getS3Client(env: Env): Promise<any | null> {
  if (!hasS3Credentials(env)) return null;
  if (cachedClient && lastAccountId === env.R2_ACCOUNT_ID) return cachedClient;

  const { S3Client } = await import("@aws-sdk/client-s3");
  lastAccountId = env.R2_ACCOUNT_ID!;
  cachedClient = new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID!,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    },
  });
  return cachedClient;
}

/** Upload an object. Returns true on success. */
export async function putObject(
  env: Env,
  key: string,
  body: ArrayBuffer | Uint8Array | string,
  contentType: string
): Promise<boolean> {
  const bucket = getBucket(env);
  if (bucket) {
    await bucket.put(key, body as any, {
      httpMetadata: { contentType },
    });
    return true;
  }

  const client = await getS3Client(env);
  if (!client) return false;

  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  await client.send(
    new PutObjectCommand({
      Bucket: env.R2_BUCKET_NAME!,
      Key: key,
      Body: body instanceof ArrayBuffer ? new Uint8Array(body) : (body as any),
      ContentType: contentType,
    })
  );
  return true;
}

/** Retrieve an object's content and metadata from R2 or S3. Returns null if not found. */
export async function getObject(
  env: Env,
  key: string
): Promise<{ body: any; contentType: string; size?: number } | null> {
  const bucket = getBucket(env);
  if (bucket) {
    const obj = await bucket.get(key);
    if (!obj) return null;
    return {
      body: obj.body,
      contentType: obj.httpMetadata?.contentType || "application/octet-stream",
      size: obj.size,
    };
  }

  const client = await getS3Client(env);
  if (!client) return null;

  try {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const res: any = await client.send(
      new GetObjectCommand({
        Bucket: env.R2_BUCKET_NAME!,
        Key: key,
      })
    );
    return {
      body: res.Body,
      contentType: res.ContentType || "application/octet-stream",
      size: res.ContentLength,
    };
  } catch {
    return null;
  }
}

/** List objects under a prefix, paginating transparently. */
export async function listObjects(
  env: Env,
  prefix: string,
  cursor?: string
): Promise<{ objects: R2ObjectSummary[]; cursor?: string; truncated: boolean }> {
  const bucket = getBucket(env);
  if (bucket) {
    const res = await bucket.list({ prefix, limit: 1000, cursor });
    return {
      objects: (res.objects || []).map((o: any) => ({
        key: o.key,
        size: o.size || 0,
        uploaded: o.uploaded ? new Date(o.uploaded) : undefined,
      })),
      cursor: res.truncated ? res.cursor : undefined,
      truncated: Boolean(res.truncated),
    };
  }

  const client = await getS3Client(env);
  if (!client) return { objects: [], truncated: false };

  const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");
  const res: any = await client.send(
    new ListObjectsV2Command({
      Bucket: env.R2_BUCKET_NAME!,
      Prefix: prefix,
      ContinuationToken: cursor,
      MaxKeys: 1000,
    })
  );
  return {
    objects: (res.Contents || []).map((o: any) => ({
      key: o.Key as string,
      size: o.Size || 0,
      uploaded: o.LastModified ? new Date(o.LastModified) : undefined,
    })),
    cursor: res.NextContinuationToken,
    truncated: Boolean(res.IsTruncated),
  };
}

/** Delete a batch of keys. Returns the keys that failed. */
export async function deleteObjects(env: Env, keys: string[]): Promise<string[]> {
  if (keys.length === 0) return [];

  const bucket = getBucket(env);
  if (bucket) {
    const failed: string[] = [];
    // The binding accepts up to 1000 keys per call.
    for (let i = 0; i < keys.length; i += 1000) {
      const chunk = keys.slice(i, i + 1000);
      try {
        await bucket.delete(chunk);
      } catch {
        for (const key of chunk) {
          try {
            await bucket.delete(key);
          } catch {
            failed.push(key);
          }
        }
      }
    }
    return failed;
  }

  const client = await getS3Client(env);
  if (!client) return keys;

  const { DeleteObjectsCommand, DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const failed: string[] = [];
  for (let i = 0; i < keys.length; i += 500) {
    const chunk = keys.slice(i, i + 500);
    try {
      const res: any = await client.send(
        new DeleteObjectsCommand({
          Bucket: env.R2_BUCKET_NAME!,
          Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true },
        })
      );
      for (const err of res?.Errors || []) {
        if (err?.Key) failed.push(err.Key);
      }
    } catch {
      for (const key of chunk) {
        try {
          await client.send(
            new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME!, Key: key })
          );
        } catch {
          failed.push(key);
        }
      }
    }
  }
  return failed;
}

async function cancelResponseBody(response: Response): Promise<void> {
  try { await response.body?.cancel(); } catch { /* Best-effort upstream response cleanup. */ }
}

/** Read a ReadableStream up to maxBytes, cancelling and returning null if exceeded. */
export async function readBoundedBody(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number
): Promise<Uint8Array | null> {
  if (!body) return new Uint8Array(0);

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let finished = false;
  let cancelled = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        cancelled = true;
        try { await reader.cancel(); } catch { /* Best-effort stream cleanup. */ }
        return null;
      }
      chunks.push(value);
    }
  } finally {
    if (!finished && !cancelled) {
      try { await reader.cancel(); } catch { /* Preserve the original read/abort error. */ }
    }
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function readBoundedResponse(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  const contentLength = response.headers.get("content-length");
  const declaredLength = contentLength === null ? 0 : Number(contentLength);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    try { await response.body?.cancel(); } catch { /* Best-effort stream cleanup. */ }
    return null;
  }
  return readBoundedBody(response.body, maxBytes);
}

/** Sniff magic bytes for supported media uploads (JPEG / PNG / WebP / PDF). */
export function detectMediaSignature(
  bytes: Uint8Array
): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }
  return null;
}

export interface R2FileMetadata {
  r2Url: string;
  r2Key: string;
  bucket: string;
  fileSize: number;
  mimeType: string;
  telegramFilePath?: string;
  uploadedAt: string;
}

export interface R2StorageAnalytics {
  configured: boolean;
  bucket: string;
  receiptsCount: number;
  receiptsTotalBytes: number;
  receiptsFormattedSize: string;
  lastReceiptUploadedAt: string | null;
  logsCount: number;
  logsTotalBytes: number;
  logsFormattedSize: string;
  totalObjects: number;
  totalStorageBytes: number;
  totalFormattedSize: string;
  lastCleanup: any;
  timestamp: string;
  scanComplete: boolean;
  continuation: string | null;
  pagesProcessed: number;
  objectsProcessed: number;
}

interface PrefixAnalytics {
  count: number;
  totalBytes: number;
  latestUploadedAt: string | null;
}
interface PrefixScanState extends PrefixAnalytics {
  cursor?: string;
  complete: boolean;
  cursorHistory: string[];
}
interface R2AnalyticsScanState {
  version: 1;
  bucket: string;
  receipts: PrefixScanState;
  logs: PrefixScanState;
  pagesProcessed: number;
}
const R2_ANALYTICS_PAGE_SIZE = 1000;
const R2_ANALYTICS_MAX_PAGES_PER_REQUEST = 10;
const R2_ANALYTICS_CURSOR_HISTORY_LIMIT = 32;
const R2_ANALYTICS_MAX_TOKEN_LENGTH = 16_384;

export class R2AnalyticsContinuationError extends Error {
  constructor() {
    super("Invalid R2 analytics continuation");
    this.name = "R2AnalyticsContinuationError";
  }
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeBase64Url(value: string): ArrayBuffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new R2AnalyticsContinuationError();
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  try {
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0)).buffer;
  } catch {
    throw new R2AnalyticsContinuationError();
  }
}
async function getAnalyticsTokenKey(env: Env): Promise<CryptoKey> {
  const secret = (env.ADMIN_API_SECRET || env.WEBHOOK_SECRET || "").trim();
  if (!secret) throw new Error("R2 analytics continuation signing is not configured");
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function fingerprintCursor(cursor: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cursor)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function emptyPrefixScan(): PrefixScanState {
  return { count: 0, totalBytes: 0, latestUploadedAt: null, complete: false, cursorHistory: [] };
}
function isPrefixScanState(value: unknown): value is PrefixScanState {
  if (!value || typeof value !== "object") return false;
  const s = value as PrefixScanState;
  return Number.isSafeInteger(s.count) && s.count >= 0 &&
    Number.isSafeInteger(s.totalBytes) && s.totalBytes >= 0 &&
    (s.latestUploadedAt === null || (typeof s.latestUploadedAt === "string" && Number.isFinite(Date.parse(s.latestUploadedAt)))) &&
    typeof s.complete === "boolean" &&
    (s.cursor === undefined || (typeof s.cursor === "string" && s.cursor.length > 0 && s.cursor.length <= 2048)) &&
    Array.isArray(s.cursorHistory) && s.cursorHistory.length <= R2_ANALYTICS_CURSOR_HISTORY_LIMIT &&
    s.cursorHistory.every((c) => /^[a-f0-9]{64}$/.test(c));
}
async function decodeAnalyticsContinuation(env: Env, token: string | null, bucket: string): Promise<R2AnalyticsScanState> {
  if (!token) return { version: 1, bucket, receipts: emptyPrefixScan(), logs: emptyPrefixScan(), pagesProcessed: 0 };
  if (token.length > R2_ANALYTICS_MAX_TOKEN_LENGTH) throw new R2AnalyticsContinuationError();
  const parts = token.split(".");
  if (parts.length !== 2) throw new R2AnalyticsContinuationError();
  const payload = decodeBase64Url(parts[0]), signature = decodeBase64Url(parts[1]);
  const key = await getAnalyticsTokenKey(env);
  if (!await crypto.subtle.verify("HMAC", key, signature, payload)) throw new R2AnalyticsContinuationError();
  let parsed: unknown;
  try { parsed = JSON.parse(new TextDecoder().decode(payload)); } catch { throw new R2AnalyticsContinuationError(); }
  if (!parsed || typeof parsed !== "object") throw new R2AnalyticsContinuationError();
  const s = parsed as R2AnalyticsScanState;
  if (s.version !== 1 || s.bucket !== bucket || !Number.isSafeInteger(s.pagesProcessed) || s.pagesProcessed < 0 ||
      !isPrefixScanState(s.receipts) || !isPrefixScanState(s.logs) ||
      (s.receipts.complete && s.receipts.cursor !== undefined) || (s.logs.complete && s.logs.cursor !== undefined)) {
    throw new R2AnalyticsContinuationError();
  }
  return s;
}
async function encodeAnalyticsContinuation(env: Env, state: R2AnalyticsScanState): Promise<string> {
  const payload = new TextEncoder().encode(JSON.stringify(state));
  const key = await getAnalyticsTokenKey(env);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, payload));
  const token = encodeBase64Url(payload) + "." + encodeBase64Url(signature);
  if (token.length > R2_ANALYTICS_MAX_TOKEN_LENGTH) throw new Error("R2 analytics continuation exceeded its size limit");
  return token;
}
async function processAnalyticsPrefix(env: Env, prefix: string, state: PrefixScanState): Promise<void> {
  if (state.complete) return;
  const page = await listObjects(env, prefix, state.cursor);
  if (typeof page.truncated !== "boolean" || !Array.isArray(page.objects) || page.objects.length > R2_ANALYTICS_PAGE_SIZE) {
    throw new Error("R2 analytics page exceeded the configured object limit");
  }
  for (const object of page.objects) {
    const size = Number(object.size || 0);
    if (!Number.isSafeInteger(size) || size < 0 || !Number.isSafeInteger(state.totalBytes + size)) {
      throw new Error("R2 analytics object size is invalid");
    }
    state.count += 1;
    state.totalBytes += size;
    if (object.uploaded) {
      const uploadedAt = object.uploaded.toISOString();
      if (!state.latestUploadedAt || uploadedAt > state.latestUploadedAt) state.latestUploadedAt = uploadedAt;
    }
  }
  if (!page.truncated) {
    state.complete = true;
    delete state.cursor;
  } else {
    const next = page.cursor;
    if (typeof next !== "string" || !next || next.length > 2048 || next === state.cursor) {
      throw new Error("R2 pagination returned a missing, malformed, or repeated continuation cursor");
    }
    const fingerprint = await fingerprintCursor(next);
    if (state.cursorHistory.includes(fingerprint)) {
      throw new Error("R2 pagination returned a repeated continuation cursor");
    }
    state.cursor = next;
    state.cursorHistory = [...state.cursorHistory, fingerprint].slice(-R2_ANALYTICS_CURSOR_HISTORY_LIMIT);
  }
}

/**
 * Processes at most 10 R2 pages (10,000 objects) per call. Signed continuation
 * tokens carry cursors and aggregate totals so scans resume without retaining
 * object listings or restarting completed pages.
 */
export async function getR2StorageAnalytics(env: Env, continuationToken: string | null = null): Promise<R2StorageAnalytics> {
  const configured = isR2Configured(env), bucket = getBucketName(env), now = new Date().toISOString();
  if (!configured) {
    return {
      configured: false, bucket, receiptsCount: 0, receiptsTotalBytes: 0, receiptsFormattedSize: "0 B",
      lastReceiptUploadedAt: null, logsCount: 0, logsTotalBytes: 0, logsFormattedSize: "0 B",
      totalObjects: 0, totalStorageBytes: 0, totalFormattedSize: "0 B", lastCleanup: getLastCleanupResult(),
      timestamp: now, scanComplete: true, continuation: null, pagesProcessed: 0, objectsProcessed: 0,
    };
  }
  const state = await decodeAnalyticsContinuation(env, continuationToken, bucket);
  let pagesProcessed = 0;
  // Round-robin prevents a large receipts prefix from starving logs.
  while (pagesProcessed < R2_ANALYTICS_MAX_PAGES_PER_REQUEST && (!state.receipts.complete || !state.logs.complete)) {
    for (const [prefix, prefixState] of [["receipts/", state.receipts], ["logs/", state.logs]] as const) {
      if (pagesProcessed >= R2_ANALYTICS_MAX_PAGES_PER_REQUEST) break;
      if (prefixState.complete) continue;
      await processAnalyticsPrefix(env, prefix, prefixState);
      pagesProcessed += 1;
    }
  }
  state.pagesProcessed += pagesProcessed;
  const scanComplete = state.receipts.complete && state.logs.complete;
  const continuation = scanComplete ? null : await encodeAnalyticsContinuation(env, state);
  const totalObjects = state.receipts.count + state.logs.count;
  const totalStorageBytes = state.receipts.totalBytes + state.logs.totalBytes;
  console.info("[R2 Analytics] bounded scan batch", {
    pagesProcessed, totalPagesProcessed: state.pagesProcessed, objectsProcessed: totalObjects,
    receiptsComplete: state.receipts.complete, logsComplete: state.logs.complete, scanComplete,
  });
  return {
    configured: true, bucket,
    receiptsCount: state.receipts.count, receiptsTotalBytes: state.receipts.totalBytes,
    receiptsFormattedSize: formatBytes(state.receipts.totalBytes), lastReceiptUploadedAt: state.receipts.latestUploadedAt,
    logsCount: state.logs.count, logsTotalBytes: state.logs.totalBytes,
    logsFormattedSize: formatBytes(state.logs.totalBytes), totalObjects, totalStorageBytes,
    totalFormattedSize: formatBytes(totalStorageBytes), lastCleanup: getLastCleanupResult(), timestamp: now,
    scanComplete, continuation, pagesProcessed, objectsProcessed: totalObjects,
  };
}

/**
 * Downloads a photo from Telegram and stores it in Cloudflare R2.
 * Uses the native R2 binding on Workers, or the S3 API elsewhere.
 * Never throws - returns null when storage is unavailable.
 */
export async function backupReceiptToR2(
  env: Env,
  botToken: string,
  fileId: string,
  depositId: number | string
): Promise<R2FileMetadata | null> {
  if (!isR2Configured(env)) {
    console.log("[R2] No R2 binding or credentials configured; skipping receipt backup.");
    return null;
  }

  try {
    // 1. Resolve the file path from Telegram
    const fileInfoRes = await fetch(
      `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
      { signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS) }
    );
    if (!fileInfoRes.ok) {
      console.warn(`[R2] Failed to get file info from Telegram: ${fileInfoRes.statusText}`);
      await cancelResponseBody(fileInfoRes);
      return null;
    }

    const fileInfo = (await fileInfoRes.json()) as {
      ok: boolean;
      result?: { file_path?: string; file_size?: number };
    };
    if (!fileInfo.ok || !fileInfo.result?.file_path) {
      console.warn("[R2] Invalid file info response from Telegram");
      return null;
    }

    const filePath = fileInfo.result.file_path;
    const declaredSize = fileInfo.result.file_size ?? 0;
    if (declaredSize > MAX_RECEIPT_BYTES) {
      console.warn(`[R2] Receipt rejected: declared size ${declaredSize} exceeds ${MAX_RECEIPT_BYTES}`);
      return null;
    }

    // 2. Download the file (size-bounded after download)
    const fileRes = await fetch(`https://api.telegram.org/file/bot${botToken}/${filePath}`, {
      signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
    });
    if (!fileRes.ok) {
      console.warn(`[R2] Failed to download image from Telegram: ${fileRes.statusText}`);
      await cancelResponseBody(fileRes);
      return null;
    }
    const bytes = await readBoundedResponse(fileRes, MAX_RECEIPT_BYTES);
    if (!bytes) {
      console.warn(`[R2] Receipt rejected: response exceeds ${MAX_RECEIPT_BYTES} bytes`);
      return null;
    }

    const mimeType = detectMediaSignature(bytes);
    if (!mimeType) {
      console.warn("[R2] Receipt rejected: unsupported or unrecognised file signature");
      return null;
    }

    // 3. Store in R2 with unguessable random token; extension from verified type.
    const extension =
      mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : mimeType === "application/pdf" ? "pdf" : "jpg";
    const randomToken = crypto.randomUUID().replace(/-/g, "");
    const key = `receipts/deposit_${depositId}_${Date.now()}_${randomToken}.${extension}`;

    const stored = await putObject(env, key, bytes, mimeType);
    if (!stored) return null;

    // Never expose a public R2/object URL for receipts.
    // Always point at the authenticated Worker proxy (ADMIN_API_SECRET / session).
    const base = (env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
    const r2Url = base
      ? `${base}/api/admin/receipts?key=${encodeURIComponent(key)}`
      : `/api/admin/receipts?key=${encodeURIComponent(key)}`;
    const fileSize = bytes.byteLength || fileInfo.result.file_size || 0;

    console.log(`[R2] Receipt stored (proxy): key=${key} (${fileSize} bytes)`);
    return {
      r2Url,
      r2Key: key,
      bucket: getBucketName(env),
      fileSize,
      mimeType,
      telegramFilePath: filePath,
      uploadedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error("[R2] Error backing up receipt to Cloudflare R2:", error);
    return null;
  }
}
