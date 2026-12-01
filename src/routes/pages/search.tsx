import { Hono } from "hono";
import type { Env } from "../../env.d";
import { searchProjectsFts } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const searchPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

searchPageRoutes.get("/search", async (c) => {
  const user = c.get("auth")?.user;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;
  const q = (c.req.query("q") || "").trim();
  const results = q ? await searchProjectsFts(c.env.DB, q, 25) : [];

  return c.html(
    <Layout
      title={q ? `Search: ${q} — Ghost` : "Search — Ghost"}
      user={user}
      unreadNotifications={unread}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Search Projects</h1>
          <p className="text-sm text-slate-400">
            Powered by SQLite FTS5 across titles, taglines, tags, and markdown.
          </p>
        </div>

        <form method="get" action="/search" className="flex gap-2">
          <input
            type="search"
            name="q"
            value={q}
            placeholder="Search hono, sqlite, cli, security..."
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Search
          </button>
        </form>

        {q ? (
          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              {results.length} result{results.length === 1 ? "" : "s"} for "{q}"
            </div>
            {results.map((p) => (
              <a
                href={`/projects/${p.slug}`}
                className="block rounded-2xl bg-slate-900 border border-slate-800 p-4 hover:border-emerald-500/40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{p.title}</span>
                  <span className="text-xs text-slate-400">
                    {p.category} • v{p.version}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{p.tagline}</p>
              </a>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-sm text-slate-400">
            Enter a query above to search indexed projects.
          </div>
        )}
      </div>
    </Layout>
  );
});
