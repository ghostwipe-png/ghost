import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listPublicProjects } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const homePageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

homePageRoutes.get("/", async (c) => {
  const user = c.get("auth")?.user;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;
  const trending = await listPublicProjects(c.env.DB, { sort: "trending", limit: 6 });
  const latest = await listPublicProjects(c.env.DB, { sort: "newest", limit: 6 });

  return c.html(
    <Layout
      title="Ghost — Developer Showcase & Edge Platform"
      user={user}
      unreadNotifications={unread}
    >
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-8 mb-8">
        <div className="max-w-2xl space-y-4">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Edge-Native • D1 + FTS5 + KV + R2
          </span>
          <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Ship, import, and discover developer builds at the edge.
          </h1>
          <p className="text-slate-400 text-sm md:text-base">
            Import GitHub repositories, manage releases, track analytics, and generate API keys with
            zero paid SaaS dependencies.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="/projects"
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Browse Projects
            </a>
            <a
              href="/studio/new"
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-800 text-white hover:bg-slate-700"
            >
              Import from GitHub
            </a>
            <a
              href="/search"
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-950 text-slate-300 border border-slate-700 hover:border-slate-500"
            >
              Search FTS5
            </a>
          </div>
        </div>
      </section>

      <section className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Trending Builds</h2>
          <a href="/projects?sort=trending" className="text-xs text-emerald-400 hover:underline">
            View all
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {trending.map((p) => (
            <a
              href={`/projects/${p.slug}`}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-4 hover:border-emerald-500/40 transition block"
            >
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span>{p.category}</span>
                <span>v{p.version}</span>
              </div>
              <div className="font-semibold text-white">{p.title}</div>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{p.tagline}</p>
              <div className="text-xs text-slate-500 mt-3">
                ♥ {p.like_count} • 👁 {p.view_count}
              </div>
            </a>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Latest Releases</h2>
          <a href="/projects?sort=newest" className="text-xs text-emerald-400 hover:underline">
            View all
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {latest.map((p) => (
            <a
              href={`/projects/${p.slug}`}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-4 hover:border-slate-600 transition block"
            >
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span>{p.category}</span>
                <span>v{p.version}</span>
              </div>
              <div className="font-semibold text-white">{p.title}</div>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{p.tagline}</p>
            </a>
          ))}
        </div>
      </section>
    </Layout>
  );
});
