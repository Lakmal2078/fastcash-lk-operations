import type { Env } from "./types";

export type Lang = "si" | "en" | "ta";

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function landingPath(lang: Lang): string {
  return lang === "en" ? "/" : `/${lang}/`;
}

export function resolveLandingPath(pathname: string): string | null {
  if (pathname === "/") return "/";
  const locale = pathname.match(/^\/(si|en|ta)\/?$/i)?.[1]?.toLowerCase() as Lang | undefined;
  return locale ? landingPath(locale) : null;
}

export function normalizePublicBaseUrl(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export function trustedPublicBaseUrl(env: Env, request: Request): string | null {
  const configured = normalizePublicBaseUrl(env.PUBLIC_BASE_URL);
  if (configured) return configured;
  if (env.BOT_MODE === "production") return null;
  try { return new URL(request.url).origin; } catch { return null; }
}

export function makeLangUrl(request: Request, targetLang: Lang): string {
  try {
    const u = new URL(request.url);
    u.searchParams.delete("lang");
    const path = landingPath(targetLang);
    return `${path}${u.search}${u.hash}`;
  } catch {
    return landingPath(targetLang);
  }
}
