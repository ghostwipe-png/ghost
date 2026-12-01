import type { FC } from "hono/jsx";

export const BookmarkButton: FC<{ projectId: string; bookmarked?: boolean }> = ({
  projectId,
  bookmarked = false
}) => {
  return (
    <button
      type="button"
      hx-post={`/api/v1/bookmarks/${encodeURIComponent(projectId)}/toggle`}
      hx-swap="none"
      onclick="window.ghostToast('Toggled bookmark', false)"
      className={
        bookmarked
          ? "px-3.5 py-2 rounded-xl text-sm bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
          : "px-3.5 py-2 rounded-xl text-sm bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700"
      }
    >
      {bookmarked ? "Bookmarked" : "Bookmark"}
    </button>
  );
};
