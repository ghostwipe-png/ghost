import { sha256Hex } from "./crypto";
import { todayUtcDateStr } from "./time";

export function extractClientIp(headers: Headers): string {
  const cfIp = headers.get("CF-Connecting-IP");
  if (cfIp && cfIp.trim().length > 0) return cfIp.trim();
  const xff = headers.get("X-Forwarded-For");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return "0.0.0.0";
}

export async function hashClientIp(
  headers: Headers,
  salt = "ghost-default-ip-salt"
): Promise<string> {
  const ip = extractClientIp(headers);
  const dailyBucket = todayUtcDateStr();
  return sha256Hex(`${salt}:${dailyBucket}:${ip}`);
}
