export function nowIso(): string {
  return new Date().toISOString();
}

export function addSecondsIso(seconds: number, fromMs = Date.now()): string {
  return new Date(fromMs + seconds * 1000).toISOString();
}

export function todayUtcDateStr(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isPastIso(isoStr: string | null | undefined, nowMs = Date.now()): boolean {
  if (!isoStr) return false;
  return Date.parse(isoStr) <= nowMs;
}
