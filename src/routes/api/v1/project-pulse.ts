import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { findProjectById } from "../../../db/queries/projects";
import { badRequest, forbidden, notFound } from "../../../lib/errors";
import { requireAuth, requireScope, type AuthContext } from "../../../middleware/auth";

interface HourlyPulseBucket {
  pings: number;
  events: number;
  versions: Record<string, number>;
  last_seen_at: string;
}

function getHourBucketKey(projectId: string, date: Date): string {
  const isoHour = date.toISOString().slice(0, 13); // YYYY-MM-DDTHH
  return `pulse:v1:${projectId}:${isoHour}`;
}

export const projectPulseRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectPulseRoutes.post("/:id/pulse", requireAuth, requireScope("projects:write"), async (c) => {
  const auth = c.get("auth")!;
  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  if (project.owner_user_id !== auth.user.id && auth.user.role !== "admin") {
    throw forbidden("Only the project owner can emit telemetry pulses");
  }

  if (!c.env.KV) {
    throw badRequest("KV binding is not configured for telemetry pulses");
  }

  const body = (await c.req.json().catch(() => null)) as {
    events?: number;
    version?: string;
  } | null;

  const eventsDelta =
    typeof body?.events === "number" && Number.isFinite(body.events)
      ? Math.min(Math.max(Math.trunc(body.events), 1), 10000)
      : 1;

  const versionTag =
    typeof body?.version === "string" && body.version.trim().length > 0
      ? body.version.trim().replace(/^v/i, "").slice(0, 32)
      : project.version;

  const now = new Date();
  const nowIsoStr = now.toISOString();
  const bucketKey = getHourBucketKey(project.id, now);

  const existing = await c.env.KV.get<HourlyPulseBucket>(bucketKey, "json");
  const bucket: HourlyPulseBucket = existing ?? {
    pings: 0,
    events: 0,
    versions: {},
    last_seen_at: nowIsoStr
  };

  bucket.pings += 1;
  bucket.events += eventsDelta;
  bucket.versions[versionTag] = (bucket.versions[versionTag] ?? 0) + 1;
  bucket.last_seen_at = nowIsoStr;

  // Keep hourly buckets for 26 hours so a rolling 24h window never misses boundary data
  await c.env.KV.put(bucketKey, JSON.stringify(bucket), {
    expirationTtl: 26 * 3600
  });

  return c.json(
    {
      recorded: true,
      project_id: project.id,
      bucket_hour: nowIsoStr.slice(0, 13),
      version: versionTag,
      events_recorded: eventsDelta,
      last_seen_at: nowIsoStr
    },
    202
  );
});

projectPulseRoutes.get("/:id/pulse", async (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=120");

  const project = await findProjectById(c.env.DB, c.req.param("id"));
  if (!project) throw notFound("Project not found");

  const viewer = c.get("auth")?.user;
  const isOwnerOrAdmin = viewer && (viewer.id === project.owner_user_id || viewer.role === "admin");

  if (project.visibility !== "public" || project.status !== "published") {
    if (!isOwnerOrAdmin) throw notFound("Project not found");
  }

  if (!c.env.KV) {
    return c.json({
      project_id: project.id,
      window_hours: 24,
      status: "unavailable",
      total_pings: 0,
      total_events: 0,
      last_seen_at: null,
      version_breakdown: {},
      hourly: []
    });
  }

  const nowMs = Date.now();
  const hourDates: Date[] = [];
  for (let i = 23; i >= 0; i--) {
    hourDates.push(new Date(nowMs - i * 3600 * 1000));
  }

  const buckets = await Promise.all(
    hourDates.map((d) => c.env.KV.get<HourlyPulseBucket>(getHourBucketKey(project.id, d), "json"))
  );

  let totalPings = 0;
  let totalEvents = 0;
  let lastSeenAt: string | null = null;
  const versionBreakdown: Record<string, number> = {};

  const hourly = hourDates.map((d, idx) => {
    const b = buckets[idx];
    const hour = d.toISOString().slice(0, 13);
    if (!b) {
      return { hour, pings: 0, events: 0 };
    }

    totalPings += b.pings;
    totalEvents += b.events;
    if (!lastSeenAt || b.last_seen_at > lastSeenAt) {
      lastSeenAt = b.last_seen_at;
    }

    for (const [ver, count] of Object.entries(b.versions)) {
      versionBreakdown[ver] = (versionBreakdown[ver] ?? 0) + count;
    }

    return {
      hour,
      pings: b.pings,
      events: b.events
    };
  });

  const isLive = lastSeenAt !== null && nowMs - Date.parse(lastSeenAt) <= 15 * 60 * 1000;

  return c.json({
    project_id: project.id,
    slug: project.slug,
    window_hours: 24,
    status: isLive ? "live" : totalPings > 0 ? "active_24h" : "idle",
    total_pings: totalPings,
    total_events: totalEvents,
    last_seen_at: lastSeenAt,
    version_breakdown: versionBreakdown,
    hourly
  });
});
