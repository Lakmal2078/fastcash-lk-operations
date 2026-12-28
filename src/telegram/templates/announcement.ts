import {
  BRAND_OFFICIAL_HEADER,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  escapeHtml,
  formatSriLankaDate,
  visibleTelegramLength,
} from "./shared";

export type AdminAnnouncementType =
  | "announcement"
  | "maintenance"
  | "important"
  | "schedule"
  | "custom";

export interface AnnouncementTemplateMeta {
  type: AdminAnnouncementType;
  emoji: string;
  buttonLabel: string;
  headerLabel: string;
  requiresTitle: boolean;
}

export const ANNOUNCEMENT_TEMPLATES: Record<AdminAnnouncementType, AnnouncementTemplateMeta> = {
  announcement: {
    type: "announcement",
    emoji: "📢",
    buttonLabel: "📢 Official Announcement",
    headerLabel: "Official Announcement",
    requiresTitle: true,
  },
  maintenance: {
    type: "maintenance",
    emoji: "⚙️",
    buttonLabel: "⚙️ Maintenance Notice",
    headerLabel: "Maintenance Notice",
    requiresTitle: true,
  },
  important: {
    type: "important",
    emoji: "⚠️",
    buttonLabel: "⚠️ Important Notice",
    headerLabel: "Important Notice",
    requiresTitle: true,
  },
  schedule: {
    type: "schedule",
    emoji: "📅",
    buttonLabel: "📅 Schedule Update",
    headerLabel: "Schedule Update",
    requiresTitle: true,
  },
  custom: {
    type: "custom",
    emoji: "✍️",
    buttonLabel: "✍️ Custom Post",
    headerLabel: "Custom Post",
    requiresTitle: false,
  },
};

export const ADMIN_ANNOUNCEMENT_TYPE_LIST: readonly AdminAnnouncementType[] = [
  "announcement",
  "maintenance",
  "important",
  "schedule",
  "custom",
];

export function isValidAnnouncementType(value: unknown): value is AdminAnnouncementType {
  return typeof value === "string" && value in ANNOUNCEMENT_TEMPLATES;
}

export interface AdminAnnouncementInput {
  templateType: AdminAnnouncementType;
  title?: string | null;
  content: string;
  date?: Date | string;
}

export interface AnnouncementValidationResult {
  valid: boolean;
  error?: string;
  renderedHtml?: string;
  visibleLength?: number;
}

/**
 * Renders a manual admin channel announcement in safe Telegram HTML.
 * - Structured types use the unified FASTCASH LK · OFFICIAL frame.
 * - Custom free-form posts escape dynamic text safely while preserving admin prose.
 */
export function renderAdminAnnouncement(input: AdminAnnouncementInput): string {
  const meta = ANNOUNCEMENT_TEMPLATES[input.templateType] || ANNOUNCEMENT_TEMPLATES.announcement;
  const contentClean = String(input.content || "").trim();
  const titleClean = String(input.title || "").trim();
  const dateLabel = formatSriLankaDate(input.date ?? new Date());

  if (meta.type === "custom") {
    const parts: string[] = [
      `<b>${escapeHtml(BRAND_OFFICIAL_HEADER)}</b>`,
      "",
    ];
    if (titleClean) {
      parts.push(`<b>${escapeHtml(titleClean)}</b>`, "");
    }
    parts.push(escapeHtml(contentClean));
    return parts.join("\n");
  }

  const lines = [
    `<b>${escapeHtml(BRAND_OFFICIAL_HEADER)}</b>`,
    "",
    `${meta.emoji} <b>${escapeHtml(meta.headerLabel)}</b>`,
    "",
    `📅 ${escapeHtml(dateLabel)}`,
    "",
  ];

  if (titleClean) {
    lines.push(`<b>${escapeHtml(titleClean)}</b>`, "");
  }

  lines.push(escapeHtml(contentClean), "", "— Fast X Cash Team");
  return lines.join("\n");
}

/**
 * Validates admin announcement inputs and rendered Telegram message length (<= 4096 visible chars).
 */
export function validateAdminAnnouncement(input: AdminAnnouncementInput): AnnouncementValidationResult {
  const meta = ANNOUNCEMENT_TEMPLATES[input.templateType];
  if (!meta) {
    return { valid: false, error: "Invalid announcement template type." };
  }
  const titleClean = String(input.title || "").trim();
  const contentClean = String(input.content || "").trim();

  if (meta.requiresTitle && !titleClean) {
    return { valid: false, error: "Title cannot be empty." };
  }
  if (titleClean.length > 200) {
    return { valid: false, error: `Title is too long (${titleClean.length}/200 characters).` };
  }
  if (!contentClean) {
    return { valid: false, error: "Content cannot be empty." };
  }

  const renderedHtml = renderAdminAnnouncement(input);
  const visibleLength = visibleTelegramLength(renderedHtml);
  if (visibleLength > TELEGRAM_MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      error: `Message exceeds Telegram's ${TELEGRAM_MAX_MESSAGE_LENGTH}-character limit (${visibleLength} characters). Please shorten the content.`,
      visibleLength,
    };
  }

  return { valid: true, renderedHtml, visibleLength };
}
