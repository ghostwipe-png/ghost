import type { FC } from "hono/jsx";
import type { CommentWithAuthor } from "../../db/queries/comments";

export const CommentTree: FC<{ comments: CommentWithAuthor[] }> = ({ comments }) => {
  const topLevel = comments.filter((c) => !c.parent_id);
  const repliesByParent = new Map<string, CommentWithAuthor[]>();
  for (const c of comments) {
    if (c.parent_id) {
      const list = repliesByParent.get(c.parent_id) ?? [];
      list.push(c);
      repliesByParent.set(c.parent_id, list);
    }
  }

  if (topLevel.length === 0) {
    return <p className="text-sm text-slate-500">No comments yet. Start the discussion.</p>;
  }

  return (
    <div className="space-y-4">
      {topLevel.map((cm) => {
        const replies = repliesByParent.get(cm.id) ?? [];
        return (
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <a
                href={`/u/${cm.author_username}`}
                className="font-medium text-white hover:text-emerald-400"
              >
                @{cm.author_username}
              </a>
              <span>{cm.created_at.slice(0, 10)}</span>
            </div>
            <p className="text-sm text-slate-300 whitespace-pre-line">
              {cm.deleted_at ? <em>Comment removed</em> : cm.body}
            </p>
            {replies.length > 0 && (
              <div className="pl-4 border-l-2 border-slate-800 space-y-3 pt-1">
                {replies.map((rep) => (
                  <div className="rounded-lg bg-slate-950/70 p-3 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <a
                        href={`/u/${rep.author_username}`}
                        className="text-slate-300 hover:text-emerald-400"
                      >
                        @{rep.author_username}
                      </a>
                      <span>{rep.created_at.slice(0, 10)}</span>
                    </div>
                    <p className="text-sm text-slate-300 whitespace-pre-line">
                      {rep.deleted_at ? <em>Comment removed</em> : rep.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
