import type { FC } from "hono/jsx";

export interface RatingSummary {
  overall: number;
  usefulness: number;
  code_quality: number;
  docs: number;
  support: number;
  review_count: number;
}

const BarRow: FC<{ label: string; value: number }> = ({ label, value }) => {
  const pct = Math.min(100, Math.max(0, (value / 5) * 100));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-slate-200">{value.toFixed(1)} / 5.0</span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

export const RatingBars: FC<{ ratings: RatingSummary }> = ({ ratings }) => {
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-3xl font-bold text-white">{ratings.overall.toFixed(1)}</div>
          <div className="text-xs text-slate-400">
            {ratings.review_count} {ratings.review_count === 1 ? "review" : "reviews"}
          </div>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          4-Axis Score
        </span>
      </div>
      <div className="space-y-3">
        <BarRow label="Usefulness" value={ratings.usefulness} />
        <BarRow label="Code Quality" value={ratings.code_quality} />
        <BarRow label="Documentation" value={ratings.docs} />
        <BarRow label="Support" value={ratings.support} />
      </div>
    </div>
  );
};
