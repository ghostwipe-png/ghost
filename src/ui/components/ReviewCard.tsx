import type { FC } from "hono/jsx";
import type { ReviewWithAuthor } from "../../db/queries/reviews";

export const ReviewCard: FC<{ review: ReviewWithAuthor }> = ({ review }) => {
  return (
    <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <a
            href={`/u/${review.author_username}`}
            className="text-sm font-medium text-white hover:text-emerald-400"
          >
            @{review.author_username}
          </a>
          <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono">
            ★ {review.overall.toFixed(1)}
          </span>
        </div>
        <span className="text-xs text-slate-500">{review.created_at.slice(0, 10)}</span>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-slate-400 font-mono">
        <span>Usefulness: {review.rating_usefulness}</span>
        <span>Code: {review.rating_code_quality}</span>
        <span>Docs: {review.rating_docs}</span>
        <span>Support: {review.rating_support}</span>
      </div>
      <p className="text-sm text-slate-300 whitespace-pre-line">{review.body}</p>
      <div className="pt-2 flex items-center justify-between text-xs text-slate-400">
        <button
          type="button"
          hx-post={`/api/v1/projects/reviews/${review.id}/helpful`}
          hx-swap="none"
          onclick="window.ghostToast('Toggled helpful vote', false)"
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
        >
          Helpful ({review.helpful_count})
        </button>
        <button
          type="button"
          onclick={`window.openReportModal('review','${review.id}')`}
          className="text-slate-500 hover:text-rose-400"
        >
          Report
        </button>
      </div>
    </div>
  );
};
