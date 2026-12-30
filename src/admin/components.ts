export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export type OperationalStateKind = "empty" | "error" | "stale" | "loading";

export function renderStateBanner(kind: OperationalStateKind, message: string): string {
  const role = kind === "error" ? "alert" : "status";
  const cls =
    kind === "error"
      ? "fx-state fx-state-error"
      : kind === "stale"
        ? "fx-state fx-state-stale"
        : "fx-state";
  return `<div class="${cls}" role="${role}">${escapeHtml(message)}</div>`;
}

export function renderStatusBadge(label: string, tone: "positive" | "negative" | "pending" | "info" | "neutral" = "neutral"): string {
  const toneStyle: Record<typeof tone, string> = {
    positive: "background:rgba(22,163,74,0.16); color:#86EFAC; border-color:rgba(22,163,74,0.45);",
    negative: "background:rgba(220,38,38,0.16); color:#FCA5A5; border-color:rgba(220,38,38,0.45);",
    pending: "background:rgba(234,179,8,0.16); color:#FDE047; border-color:rgba(234,179,8,0.45);",
    info: "background:rgba(40,181,255,0.14); color:#7DD3FC; border-color:rgba(40,181,255,0.42);",
    neutral: "background:rgba(167,182,202,0.12); color:#A7B6CA; border-color:rgba(167,182,202,0.28);",
  };
  return `<span class="badge" style="${toneStyle[tone]}">${escapeHtml(label)}</span>`;
}

/**
 * Masks bank/wallet/contact env values for authenticated admin HTML so full
 * account numbers, phone numbers, or instructions are never exposed in markup.
 */
export function maskPaymentSetting(raw?: string | null): string {
  const value = (raw || "").trim();
  if (!value) return "Not Configured";
  const compact = value.replace(/\s+/g, "");
  if (compact.length >= 6) {
    return `Configured (••••${compact.slice(-4)})`;
  }
  return "Configured";
}
