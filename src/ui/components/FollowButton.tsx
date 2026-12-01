import type { FC } from "hono/jsx";

export const FollowButton: FC<{ username: string; following: boolean }> = ({
  username,
  following
}) => {
  return (
    <button
      type="button"
      hx-post={`/api/v1/users/${encodeURIComponent(username)}/follow`}
      hx-swap="none"
      onclick="window.ghostToast('Updated follow state', false)"
      className={
        following
          ? "px-4 py-2 rounded-xl text-sm font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700"
          : "px-4 py-2 rounded-xl text-sm font-medium bg-emerald-500 text-slate-950 hover:bg-emerald-400"
      }
    >
      {following ? "Following" : "Follow"}
    </button>
  );
};
