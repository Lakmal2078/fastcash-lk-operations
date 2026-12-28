import { InlineKeyboard } from "grammy";
import * as db from "../db";
import { logEvent } from "../observability";
import { escapeHtml } from "../telegram/templates";
import type { Env } from "../types";
import { replyOrEdit, type MyContext } from "./context";

export type BroadcastCategory = "PROMOTIONAL" | "SERVICE" | "SPORTS";

export interface BroadcastDraft {
  draftId: string;
  category: BroadcastCategory;
  title: string;
  content: string;
  createdAt: number;
}

export function formatBroadcastMessageHtml(title: string, content: string, category: BroadcastCategory): string {
  const badge =
    category === "SERVICE"
      ? "🔔 <b>SERVICE NOTICE</b>"
      : category === "SPORTS"
      ? "⚽ <b>SPORTS UPDATE</b>"
      : "📢 <b>ANNOUNCEMENT</b>";
  return [
    `<b>FAST X CASH</b>`,
    badge,
    "",
    ...(title.trim() ? [`<b>${escapeHtml(title.trim())}</b>`, ""] : []),
    escapeHtml(content.trim()),
  ].join("\n");
}

export function renderBroadcastStatusHtml(job: any): string {
  const total = Math.max(0, Number(job.total_recipients || 0));
  const sent = Math.max(0, Number(job.sent_count || 0));
  const failed = Math.max(0, Number(job.failed_count || 0));
  const blocked = Math.max(0, Number(job.blocked_count || 0));
  const skipped = Math.max(0, Number(job.skipped_count || 0));
  const processed = sent + failed + blocked;
  const pending = Math.max(0, total - processed);
  const pct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 100;

  return [
    `📢 <b>BROADCAST JOB #${job.id}</b>`,
    "━━━━━━━━━━━━━━━━━━",
    `📋 Title: <b>${escapeHtml(job.title)}</b>`,
    `🏷️ Category: <b>${escapeHtml(job.category)}</b>`,
    `⚙️ Status: <b>${escapeHtml(job.status)}</b> (${pct}%)`,
    "",
    `• 👥 Eligible Recipients: <b>${total.toLocaleString()}</b>`,
    `• 📩 Sent: <b>${sent.toLocaleString()}</b>`,
    `• ⏳ Pending: <b>${pending.toLocaleString()}</b>`,
    `• 🚫 Blocked: <b>${blocked.toLocaleString()}</b>`,
    `• ⚠️ Failed: <b>${failed.toLocaleString()}</b>`,
    `• 🛡️ Opted-Out / Excluded: <b>${skipped.toLocaleString()}</b>`,
  ].join("\n");
}

export function buildBroadcastStatusKeyboard(job: any): InlineKeyboard {
  const kb = new InlineKeyboard();
  const status = String(job.status || "").toUpperCase();
  if (status === "QUEUED" || status === "PROCESSING") {
    kb.text("⏸️ Pause", `bcast:pause:${job.id}`)
      .text("⚡ Run Batch Now", `bcast:tick:${job.id}`)
      .row()
      .text("🛑 Cancel Job", `bcast:cancel:${job.id}`)
      .row();
  } else if (status === "PAUSED") {
    kb.text("▶️ Resume", `bcast:resume:${job.id}`)
      .text("🛑 Cancel Job", `bcast:cancel:${job.id}`)
      .row();
  }
  kb.text("🔄 Refresh", `bcast:status:${job.id}`)
    .text("📋 All Jobs", "bcast:list")
    .row()
    .text("⬅️ Admin Panel", "admin_panel");
  return kb;
}

export async function renderBroadcastHub(ctx: MyContext, isEdit = false): Promise<void> {
  const jobs = await db.listBroadcastJobs(ctx.env.DB, 5);
  const activeCount = jobs.filter((j) => j.status === "QUEUED" || j.status === "PROCESSING").length;

  const lines = [
    "📢 <b>DURABLE BROADCAST CENTRE</b>",
    "━━━━━━━━━━━━━━━━━━",
    `Active Queued Jobs: <b>${activeCount}</b>`,
    "<i>Promotional broadcasts automatically respect user opt-in and self-exclusion settings.</i>",
  ];

  const kb = new InlineKeyboard()
    .text("➕ Create New Broadcast", "bcast:new")
    .row();

  for (const job of jobs) {
    kb.text(`#${job.id} [${job.status}] ${String(job.title || "").slice(0, 24)}`, `bcast:status:${job.id}`).row();
  }
  kb.text("⬅️ Admin Panel", "admin_panel");

  await replyOrEdit(ctx, lines.join("\n"), { parse_mode: "HTML", reply_markup: kb }, isEdit);
}

/**
 * Processes a rate-limited chunk of pending/retryable D1 broadcast deliveries.
 * Safe to invoke from the existing 5-minute maintenance cron or admin "Run Batch Now".
 * Respects real Telegram 429 retry_after intervals without dropping jobs on Worker timeout.
 */
export async function processPendingBroadcastChunks(
  env: Partial<Env>,
  options?: { jobId?: number; maxDeliveries?: number }
): Promise<{ jobsProcessed: number; sent: number; failed: number; blocked: number; rateLimited: number }> {
  const result = { jobsProcessed: 0, sent: 0, failed: 0, blocked: 0, rateLimited: 0 };
  if (!env.DB || typeof env.DB.prepare !== "function" || !env.BOT_TOKEN) return result;

  const limit = Math.max(1, Math.min(options?.maxDeliveries ?? 20, 40));

  let job: any = null;
  try {
    if (options?.jobId) {
      job = await env.DB.prepare(
        `SELECT * FROM broadcast_jobs WHERE id = ? AND status IN ('QUEUED', 'PROCESSING')`
      ).bind(options.jobId).first<any>();
    } else {
      job = await env.DB.prepare(
        `SELECT * FROM broadcast_jobs WHERE status IN ('QUEUED', 'PROCESSING') ORDER BY id ASC LIMIT 1`
      ).first<any>();
    }
  } catch {
    return result;
  }

  if (!job) return result;
  result.jobsProcessed = 1;

  await db.updateBroadcastJobStatus(env.DB, Number(job.id), "PROCESSING");

  const deliveries = (
    await env.DB.prepare(
      `SELECT * FROM broadcast_deliveries
       WHERE job_id = ?
         AND (status = 'PENDING' OR (status = 'FAILED' AND attempts < 3))
         AND (next_retry_at IS NULL OR datetime(next_retry_at) <= datetime('now'))
       ORDER BY id ASC
       LIMIT ?`
    ).bind(job.id, limit).all<any>()
  ).results || [];

  for (const delivery of deliveries) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: delivery.user_id,
          text: job.message_html,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      });
      const data = (await resp.json().catch(() => ({ ok: false }))) as {
        ok?: boolean;
        error_code?: number;
        description?: string;
        parameters?: { retry_after?: number };
      };

      if (resp.ok && data.ok) {
        result.sent++;
        await env.DB.prepare(
          `UPDATE broadcast_deliveries
           SET status = 'SENT', attempts = attempts + 1, sent_at = datetime('now'), last_error = NULL, next_retry_at = NULL, updated_at = datetime('now')
           WHERE id = ?`
        ).bind(delivery.id).run();
      } else if (resp.status === 429 || data.error_code === 429) {
        result.rateLimited++;
        result.failed++;
        const retryAfterSec = Math.max(5, Number(data.parameters?.retry_after || 30));
        await env.DB.prepare(
          `UPDATE broadcast_deliveries
           SET status = 'FAILED', attempts = attempts + 1,
               next_retry_at = datetime('now', '+' || ? || ' seconds'),
               last_error = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).bind(retryAfterSec, (data.description || "429 Too Many Requests").slice(0, 250), delivery.id).run();
        // Stop current chunk immediately when Telegram rate-limits us; next cron resumes cleanly
        break;
      } else if (
        resp.status === 403 ||
        data.error_code === 403 ||
        String(data.description || "").toLowerCase().includes("blocked") ||
        String(data.description || "").toLowerCase().includes("user is deactivated")
      ) {
        result.blocked++;
        await env.DB.prepare(
          `UPDATE broadcast_deliveries
           SET status = 'BLOCKED', attempts = attempts + 1, last_error = ?, next_retry_at = NULL, updated_at = datetime('now')
           WHERE id = ?`
        ).bind((data.description || "Forbidden / Blocked").slice(0, 250), delivery.id).run();
      } else {
        result.failed++;
        await env.DB.prepare(
          `UPDATE broadcast_deliveries
           SET status = 'FAILED', attempts = attempts + 1,
               next_retry_at = datetime('now', '+5 minutes'),
               last_error = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).bind((data.description || `HTTP ${resp.status}`).slice(0, 250), delivery.id).run();
      }
    } catch (err) {
      result.failed++;
      const errMsg = err instanceof Error ? err.message : String(err);
      await env.DB.prepare(
        `UPDATE broadcast_deliveries
         SET status = 'FAILED', attempts = attempts + 1,
             next_retry_at = datetime('now', '+5 minutes'),
             last_error = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).bind(errMsg.slice(0, 250), delivery.id).run();
    }
  }

  await db.refreshBroadcastJobCounts(env.DB, Number(job.id));
  logEvent({
    event: "cron",
    message: "broadcast_chunk_processed",
    meta: { jobId: Number(job.id), sent: result.sent, failed: result.failed, blocked: result.blocked },
  });
  return result;
}

/**
 * Retries previously failed user notifications stored in `notification_deliveries`.
 */
export async function processPendingNotifications(
  env: Partial<Env>,
  maxDeliveries = 15
): Promise<{ attempted: number; sent: number; failed: number; blocked: number }> {
  const stats = { attempted: 0, sent: 0, failed: 0, blocked: 0 };
  if (!env.DB || typeof env.DB.prepare !== "function" || !env.BOT_TOKEN) return stats;

  const rows = await db.getPendingNotificationDeliveries(env.DB, maxDeliveries);
  for (const row of rows) {
    stats.attempted++;
    try {
      const resp = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: row.user_id,
          text: row.payload_html,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      });
      const data = (await resp.json().catch(() => ({ ok: false }))) as {
        ok?: boolean;
        error_code?: number;
        description?: string;
        parameters?: { retry_after?: number };
      };

      if (resp.ok && data.ok) {
        stats.sent++;
        await db.markNotificationDeliveryResult(env.DB, Number(row.id), "SENT");
      } else if (resp.status === 403 || data.error_code === 403 || String(data.description || "").toLowerCase().includes("blocked")) {
        stats.blocked++;
        await db.markNotificationDeliveryResult(env.DB, Number(row.id), "BLOCKED", data.description || "Blocked");
      } else {
        stats.failed++;
        const retrySec = resp.status === 429 ? Math.max(15, Number(data.parameters?.retry_after || 60)) : 300;
        await db.markNotificationDeliveryResult(
          env.DB,
          Number(row.id),
          "FAILED",
          data.description || `HTTP ${resp.status}`,
          retrySec
        );
      }
    } catch (err) {
      stats.failed++;
      await db.markNotificationDeliveryResult(
        env.DB,
        Number(row.id),
        "FAILED",
        err instanceof Error ? err.message : String(err),
        300
      );
    }
  }
  return stats;
}
