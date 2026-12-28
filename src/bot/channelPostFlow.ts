import { InlineKeyboard } from "grammy";
import {
  ADMIN_ANNOUNCEMENT_TYPE_LIST,
  ANNOUNCEMENT_TEMPLATES,
  DIVIDER_HEAVY,
  escapeHtml,
  type AdminAnnouncementType,
  validateAdminAnnouncement,
} from "../telegram/templates";

export const CHANNEL_POST_DRAFT_TTL_MS = 30 * 60_000;

export interface ChannelPostDraft {
  draftId: string;
  templateType: AdminAnnouncementType;
  title: string;
  content: string;
  createdAt: number;
  editingField?: "title" | "content" | null;
}

export function createDraftId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
}

export function isDraftExpired(draft: Partial<ChannelPostDraft> | null | undefined, now = Date.now()): boolean {
  if (!draft || typeof draft.createdAt !== "number" || !Number.isFinite(draft.createdAt)) return true;
  return now - draft.createdAt > CHANNEL_POST_DRAFT_TTL_MS;
}

export function buildTemplateSelectKeyboard(): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const type of ADMIN_ANNOUNCEMENT_TYPE_LIST) {
    const meta = ANNOUNCEMENT_TEMPLATES[type];
    kb.text(meta.buttonLabel, `chpost:tpl:${type}`).row();
  }
  kb.text("❌ Cancel", "chpost:can:menu");
  return kb;
}

export function buildPreviewKeyboard(draft: ChannelPostDraft): InlineKeyboard {
  const meta = ANNOUNCEMENT_TEMPLATES[draft.templateType];
  const kb = new InlineKeyboard()
    .text("✅ Publish to Channel", `chpost:pub:${draft.draftId}`)
    .row();

  if (meta.requiresTitle) {
    kb.text("✏️ Edit Title", `chpost:editt:${draft.draftId}`)
      .text("✏️ Edit Content", `chpost:editc:${draft.draftId}`)
      .row();
  } else {
    kb.text("✏️ Edit Content", `chpost:editc:${draft.draftId}`)
      .text("➕ Add/Edit Title", `chpost:editt:${draft.draftId}`)
      .row();
  }

  kb.text("🔄 Change Template", `chpost:tplm:${draft.draftId}`)
    .text("❌ Cancel", `chpost:can:${draft.draftId}`);
  return kb;
}

export function buildPreviewMessageHtml(draft: ChannelPostDraft): {
  valid: boolean;
  error?: string;
  previewHtml?: string;
  publishHtml?: string;
  visibleLength?: number;
} {
  const validation = validateAdminAnnouncement({
    templateType: draft.templateType,
    title: draft.title,
    content: draft.content,
  });

  if (!validation.valid || !validation.renderedHtml) {
    return { valid: false, error: validation.error || "Invalid announcement content." };
  }

  const meta = ANNOUNCEMENT_TEMPLATES[draft.templateType];
  const previewHtml = [
    `👁️ <b>PREVIEW — ${escapeHtml(meta.headerLabel.toUpperCase())}</b>`,
    `<i>Characters: ${validation.visibleLength} / 4096</i>`,
    DIVIDER_HEAVY,
    "",
    validation.renderedHtml,
    "",
    DIVIDER_HEAVY,
    "<i>Review carefully before publishing to the public Telegram channel.</i>",
  ].join("\n");

  return {
    valid: true,
    previewHtml,
    publishHtml: validation.renderedHtml,
    visibleLength: validation.visibleLength,
  };
}
