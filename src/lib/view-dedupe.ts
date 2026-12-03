import type { KVNamespace } from "@cloudflare/workers-types";
import { sha256Hex } from "./crypto";

export interface ViewDedupeResult {
  shouldRecord: boolean;
  viewerHash: string;
  dayUtc: string;
}

export async function evaluateProjectViewDedupe(opts: {
  kv?: KVNamespace;
  projectId: string;
  request: Request;
  userId?: string | null;
}): Promise<ViewDedupeResult> {
  const dayUtc = new Date().toISOString().slice(0, 10);
  const ip =
    opts.request.headers.get("CF-Connecting-IP") ??
    opts.request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "unknown";
  const ua = opts.request.headers.get("User-Agent") ?? "";

  const actorKey = opts.userId ? `u:${opts.userId}` : `anon:${ip}:${ua}`;
  const viewerHash = await sha256Hex(`${actorKey}|${opts.projectId}|${dayUtc}`);

  // Skip prefetch requests and common bots/crawlers
  const purpose =
    opts.request.headers.get("Purpose") ?? opts.request.headers.get("Sec-Purpose") ?? "";
  if (purpose.toLowerCase().includes("prefetch")) {
    return { shouldRecord: false, viewerHash, dayUtc };
  }
  if (/bot|crawler|spider|headless|lighthouse|pingdom|uptime|slurp/i.test(ua)) {
    return { shouldRecord: false, viewerHash, dayUtc };
  }

  if (!opts.kv) {
    return { shouldRecord: true, viewerHash, dayUtc };
  }

  const kvKey = `pview:${opts.projectId}:${dayUtc}:${viewerHash}`;
  const seen = await opts.kv.get(kvKey);
  if (seen !== null) {
    return { shouldRecord: false, viewerHash, dayUtc };
  }

  // Expire after 36 hours so UTC day rollovers stay clean
  await opts.kv.put(kvKey, "1", { expirationTtl: 129600 });
  return { shouldRecord: true, viewerHash, dayUtc };
}
