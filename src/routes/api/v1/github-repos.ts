import type { KVNamespace } from "@cloudflare/workers-types";
import { Hono } from "hono";
import type { Env } from "../../../env.d";
import { requireAuth, type AuthContext } from "../../../middleware/auth";

export interface GitHubConnectionRecord {
  login: string;
  accessToken?: string;
  connectedAt: string;
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  clone_url: string;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  private: boolean;
  updated_at: string;
}

interface ConnectRequestBody {
  login?: string;
  accessToken?: string;
}

export const githubReposRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

export async function getUserGitHubConnection(
  kv: KVNamespace<string>,
  userId: string
): Promise<GitHubConnectionRecord | null> {
  const raw = await kv.get(`github:conn:${userId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GitHubConnectionRecord;
  } catch {
    return null;
  }
}

export async function setUserGitHubConnection(
  kv: KVNamespace<string>,
  userId: string,
  conn: GitHubConnectionRecord
): Promise<void> {
  await kv.put(`github:conn:${userId}`, JSON.stringify(conn));
}

export async function clearUserGitHubConnection(
  kv: KVNamespace<string>,
  userId: string
): Promise<void> {
  await kv.delete(`github:conn:${userId}`);
}

function parseCachedRepos(raw: string | null): GitHubRepoSummary[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GitHubRepoSummary[]) : [];
  } catch {
    return [];
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchGitHubWithRetry(
  endpoint: string,
  headers: Record<string, string>,
  maxRetries = 2
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(endpoint, {
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (attempt < maxRetries && [502, 503, 504].includes(res.status)) {
        await sleep(250 * (attempt + 1));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await sleep(250 * (attempt + 1));
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("GitHub fetch failed");
}

githubReposRoutes.post("/connect", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const body = (await c.req.json().catch(() => ({}))) as ConnectRequestBody;
  const login = (body.login ?? "").trim().replace(/^@/, "");

  if (!login || !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(login)) {
    return c.json(
      { error: { code: "INVALID_GITHUB_LOGIN", message: "Enter a valid GitHub username." } },
      400
    );
  }

  const record: GitHubConnectionRecord = {
    login,
    accessToken: body.accessToken?.trim() || undefined,
    connectedAt: new Date().toISOString()
  };

  await setUserGitHubConnection(c.env.KV, user.id, record);
  await Promise.all([
    c.env.KV.delete(`github:repos:${user.id}`),
    c.env.KV.delete(`github:cooldown:${user.id}`)
  ]);

  return c.json({
    connected: true,
    connection: { login: record.login, connectedAt: record.connectedAt }
  });
});

githubReposRoutes.delete("/connect", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  await clearUserGitHubConnection(c.env.KV, user.id);
  await Promise.all([
    c.env.KV.delete(`github:repos:${user.id}`),
    c.env.KV.delete(`github:cooldown:${user.id}`)
  ]);
  return c.json({ connected: false });
});

githubReposRoutes.get("/repos", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const refresh = c.req.query("refresh") === "1";
  const conn = await getUserGitHubConnection(c.env.KV, user.id);

  if (!conn) {
    return c.json({
      connected: false,
      repos: [],
      message: "GitHub account is not connected yet."
    });
  }

  const cacheKey = `github:repos:${user.id}`;
  const cooldownKey = `github:cooldown:${user.id}`;
  const existingCached = parseCachedRepos(await c.env.KV.get(cacheKey));

  if (!refresh && existingCached.length > 0) {
    return c.json({
      connected: true,
      login: conn.login,
      cached: true,
      repos: existingCached
    });
  }

  const inCooldown = await c.env.KV.get(cooldownKey);
  if (inCooldown && existingCached.length > 0) {
    return c.json({
      connected: true,
      login: conn.login,
      cached: true,
      stale: true,
      repos: existingCached
    });
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Ghost-Edge-Platform",
    "X-GitHub-Api-Version": "2022-11-28"
  };

  const token = conn.accessToken || c.env.GITHUB_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const endpoint = conn.accessToken
    ? "https://api.github.com/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator"
    : `https://api.github.com/users/${encodeURIComponent(conn.login)}/repos?sort=updated&per_page=50&type=owner`;

  let ghRes: Response;
  try {
    ghRes = await fetchGitHubWithRetry(endpoint, headers);
  } catch {
    if (existingCached.length > 0) {
      return c.json({
        connected: true,
        login: conn.login,
        cached: true,
        stale: true,
        repos: existingCached
      });
    }
    return c.json(
      {
        connected: true,
        login: conn.login,
        repos: [],
        error: {
          code: "GITHUB_TIMEOUT_OR_NETWORK",
          message: "Timed out or failed connecting to GitHub API. Please try again."
        }
      },
      504
    );
  }

  const remaining = ghRes.headers.get("x-ratelimit-remaining");
  if (remaining === "0") {
    await c.env.KV.put(cooldownKey, "1", { expirationTtl: 120 });
  }

  if (!ghRes.ok) {
    const status = ghRes.status;
    if (status === 403 || status === 429) {
      await c.env.KV.put(cooldownKey, "1", { expirationTtl: 120 });
    }
    if (existingCached.length > 0) {
      return c.json({
        connected: true,
        login: conn.login,
        cached: true,
        stale: true,
        repos: existingCached
      });
    }

    return c.json(
      {
        connected: true,
        login: conn.login,
        repos: [],
        error: {
          code: status === 403 || status === 429 ? "GITHUB_RATE_LIMITED" : "GITHUB_UPSTREAM_ERROR",
          message:
            status === 403 || status === 429
              ? "GitHub API rate limit reached. Try again shortly or configure GITHUB_TOKEN."
              : `GitHub API responded with HTTP ${status}.`
        }
      },
      status === 403 || status === 429 ? 429 : 502
    );
  }

  const rawPayload = await ghRes.json().catch(() => []);
  const rawList = Array.isArray(rawPayload) ? (rawPayload as Array<Record<string, unknown>>) : [];

  const repos: GitHubRepoSummary[] = rawList.map((r) => ({
    id: Number(r.id ?? 0),
    name: String(r.name ?? ""),
    full_name: String(r.full_name ?? ""),
    description: typeof r.description === "string" ? r.description : null,
    html_url: String(r.html_url ?? ""),
    clone_url: String(r.clone_url ?? ""),
    default_branch: typeof r.default_branch === "string" ? r.default_branch : "main",
    language: typeof r.language === "string" ? r.language : null,
    stargazers_count: Number(r.stargazers_count ?? 0),
    private: Boolean(r.private),
    updated_at: String(r.updated_at ?? "")
  }));

  await c.env.KV.put(cacheKey, JSON.stringify(repos), { expirationTtl: 300 });

  return c.json({ connected: true, login: conn.login, cached: false, repos });
});
