import { badRequest } from "../lib/errors";
import { safeFetchSsrf } from "../lib/url";
import { slugify } from "../lib/slugify";

export interface ImportedGithubDraft {
  title: string;
  slug: string;
  tagline: string;
  description: string;
  tech_tags: string[];
  repo_url: string;
}

export function parseGithubRepoUrl(rawUrl: string): {
  owner: string;
  repo: string;
  normalizedUrl: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw badRequest("Invalid GitHub repository URL");
  }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "github.com") {
    throw badRequest("Only https://github.com/<owner>/<repo> URLs are supported");
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) {
    throw badRequest("GitHub URL must include owner and repository name");
  }
  const owner = parts[0]!;
  const repo = parts[1]!.replace(/\.git$/i, "");
  return {
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`
  };
}

async function fetchReadmeFallback(owner: string, repo: string): Promise<string> {
  const branches = ["HEAD", "main", "master"];
  for (const branch of branches) {
    try {
      const res = await safeFetchSsrf(
        `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/README.md`,
        { headers: { "User-Agent": "Ghost-Edge-Platform" }, timeoutMs: 8000 }
      );
      if (res.ok) {
        return (await res.text()).slice(0, 45_000);
      }
    } catch {
      // Try next branch
    }
  }
  return "";
}

export async function importProjectFromGithub(
  rawUrl: string,
  githubToken?: string
): Promise<ImportedGithubDraft> {
  const { owner, repo, normalizedUrl } = parseGithubRepoUrl(rawUrl);
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Ghost-Edge-Platform"
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }

  let repoData: {
    name?: string;
    description?: string | null;
    topics?: string[];
    language?: string | null;
  } | null = null;

  const repoRes = await safeFetchSsrf(`https://api.github.com/repos/${owner}/${repo}`, {
    headers,
    timeoutMs: 8000
  });

  if (repoRes.ok) {
    repoData = (await repoRes.json()) as {
      name?: string;
      description?: string | null;
      topics?: string[];
      language?: string | null;
    };
  } else if (repoRes.status !== 403 && repoRes.status !== 429) {
    throw badRequest(`Unable to fetch GitHub repository (${repoRes.status})`);
  }

  const readmeText = await fetchReadmeFallback(owner, repo);

  const tags = new Set<string>();
  if (repoData?.language) tags.add(repoData.language.toLowerCase());
  for (const t of repoData?.topics ?? []) {
    if (tags.size >= 12) break;
    tags.add(t.toLowerCase());
  }

  const firstReadmeLine = readmeText
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .find((line) => line.length > 0 && !line.startsWith("![") && !line.startsWith("[!"));

  const title = (repoData?.name ?? repo).slice(0, 140);
  const tagline = (
    repoData?.description ??
    firstReadmeLine ??
    `Open-source project ${owner}/${repo}`
  ).slice(0, 140);
  const description = readmeText || tagline;

  return {
    title,
    slug: slugify(title),
    tagline,
    description,
    tech_tags: Array.from(tags),
    repo_url: normalizedUrl
  };
}
