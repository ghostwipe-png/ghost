export function computeRankScore(input: {
  likes: number;
  comments: number;
  reviews: number;
  publishedAtIso: string | null;
  nowMs?: number;
}): number {
  const now = input.nowMs ?? Date.now();
  const baseEngagement = input.likes * 3 + input.comments * 2 + input.reviews * 4;
  if (!input.publishedAtIso) {
    return Number(baseEngagement.toFixed(4));
  }
  const publishedMs = Date.parse(input.publishedAtIso);
  if (Number.isNaN(publishedMs)) {
    return Number(baseEngagement.toFixed(4));
  }
  const ageDays = Math.max(0, (now - publishedMs) / (1000 * 60 * 60 * 24));
  // Exponential decay with a 14-day half-life / decay window
  const recencyBoost = 10 * Math.exp(-ageDays / 14);
  return Number((baseEngagement + recencyBoost).toFixed(4));
}
