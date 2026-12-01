export const SESSION_COOKIE_NAME = "__Host-ghost_session";
export const CSRF_COOKIE_NAME = "__Host-ghost_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

export function isSecureRequest(requestUrl: string, environment?: string): boolean {
  return requestUrl.startsWith("https://") || environment === "production";
}

export function getSessionCookieName(requestUrl: string, environment?: string): string {
  return isSecureRequest(requestUrl, environment) ? SESSION_COOKIE_NAME : "ghost_session";
}

export function getCsrfCookieName(requestUrl: string, environment?: string): string {
  return isSecureRequest(requestUrl, environment) ? CSRF_COOKIE_NAME : "ghost_csrf";
}

export const SESSION_TTL_DEFAULT_SEC = 60 * 60 * 24; // 24h
export const SESSION_TTL_REMEMBER_SEC = 60 * 60 * 24 * 30; // 30d
export const PASSWORD_RESET_TTL_SEC = 60 * 15; // 15m
export const EMAIL_VERIFY_TTL_SEC = 60 * 60 * 24; // 24h
export const SOFT_DELETE_RETENTION_DAYS = 30;

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const MAX_COVER_BYTES = 5 * 1024 * 1024;
export const MAX_GALLERY_BYTES = 5 * 1024 * 1024;
export const MAX_GALLERY_ITEMS = 6;
export const MAX_COMMENT_DEPTH = 2;
export const COMMENT_EDIT_WINDOW_MS = 15 * 60 * 1000;
export const MAX_HEALTH_MONITORS_PER_PROJECT = 3;
export const MAX_PROXY_ENDPOINTS_PER_PROJECT = 2;
export const PROXY_TIMEOUT_MS = 10_000;
export const PROXY_MAX_RESPONSE_BYTES = 1024 * 1024;
export const FREE_DAILY_PROXY_QUOTA = 1000;
export const MAX_WEBHOOKS_PER_USER = 5;

export const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

export const PROJECT_CATEGORIES = [
  "general",
  "cli-tools",
  "web-apps",
  "developer-tools",
  "ai-ml",
  "databases",
  "security",
  "apis-sdks"
] as const;
