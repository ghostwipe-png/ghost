import type { Ai } from "@cloudflare/workers-types";

export interface ProjectEnrichmentInput {
  title: string;
  description: string;
  category?: string;
  repoUrl?: string | null;
}

export interface ProjectEnrichmentResult {
  tagline: string;
  tags: string[];
  source: "workers-ai" | "heuristic";
}

function normalizeTags(rawTags: unknown, fallbackText: string): string[] {
  const cleaned = Array.isArray(rawTags)
    ? rawTags
        .filter((t): t is string => typeof t === "string")
        .map((t) =>
          t
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 24)
        )
        .filter((t) => t.length >= 2)
    : [];

  if (cleaned.length > 0) {
    return Array.from(new Set(cleaned)).slice(0, 6);
  }

  const haystack = fallbackText.toLowerCase();
  const candidates: Array<[string, RegExp]> = [
    ["kotlin", /\bkotlin\b/],
    ["jetpack-compose", /\b(compose|jetpack)\b/],
    ["android", /\bandroid\b/],
    ["cloudflare-workers", /\b(cloudflare|workers|wrangler)\b/],
    ["d1", /\bd1\b/],
    ["hono", /\bhono\b/],
    ["typescript", /\b(typescript|ts)\b/],
    ["rust", /\brust\b/],
    ["pwa", /\bpwa|service-worker|manifest\b/],
    ["open-source", /\bopen-source|gpl|mit|apache\b/]
  ];

  const matched = candidates.filter(([, rx]) => rx.test(haystack)).map(([tag]) => tag);
  return matched.length > 0 ? matched.slice(0, 6) : ["developer-tool", "edge"];
}

function buildFallbackTagline(title: string, description: string): string {
  const firstSentence = description
    .replace(/[#*`>\-\[\]()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)[0];

  if (firstSentence && firstSentence.length >= 12) {
    return firstSentence.slice(0, 160);
  }
  return `${title.trim()} — built and published on Ghost.`.slice(0, 160);
}

export async function enrichProjectMetadata(
  ai: Ai | undefined,
  input: ProjectEnrichmentInput
): Promise<ProjectEnrichmentResult> {
  const combinedText = `${input.title}\n${input.category ?? ""}\n${input.repoUrl ?? ""}\n${input.description}`;

  if (!ai) {
    return {
      tagline: buildFallbackTagline(input.title, input.description),
      tags: normalizeTags([], combinedText),
      source: "heuristic"
    };
  }

  try {
    const aiAny = ai as unknown as {
      run: (model: string, params: Record<string, unknown>) => Promise<{ response?: string }>;
    };

    const prompt = [
      'Return strictly valid JSON with keys "tagline" (max 140 chars) and "tags" (array of up to 6 lowercase hyphenated strings).',
      `Project Title: ${input.title}`,
      `Category: ${input.category ?? "general"}`,
      `Description: ${input.description.slice(0, 2000)}`
    ].join("\n");

    const out = await aiAny.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        { role: "system", content: "You output compact, valid JSON only." },
        { role: "user", content: prompt }
      ],
      max_tokens: 220
    });

    const rawText = typeof out?.response === "string" ? out.response : "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { tagline?: unknown; tags?: unknown };
      const tagline =
        typeof parsed.tagline === "string" && parsed.tagline.trim().length >= 8
          ? parsed.tagline.trim().slice(0, 160)
          : buildFallbackTagline(input.title, input.description);
      const tags = normalizeTags(parsed.tags, combinedText);
      return { tagline, tags, source: "workers-ai" };
    }
  } catch {
    // Fall back deterministically if Workers AI is unavailable or returns non-JSON
  }

  return {
    tagline: buildFallbackTagline(input.title, input.description),
    tags: normalizeTags([], combinedText),
    source: "heuristic"
  };
}
