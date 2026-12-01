import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listPublicProjects, searchProjectsFts } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";
import { ProjectCard } from "../../ui/components/ProjectCard";

export const feedPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

feedPageRoutes.get("/", async (c) => {
  const user = c.get("auth")?.user ?? null;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;
  const trending = await listPublicProjects(c.env.DB, { sort: "trending", limit: 12 });

  return c.html(
    <Layout
      title="Ghost — Developer Project Discovery"
      canonicalUrl={`${c.env.APP_URL}/`}
      user={user}
      unreadNotifications={unread}
    >
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 border border-slate-800 p-8 mb-10">
        <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">
          Edge Developer Directory
        </span>
        <h1 className="text-3xl md:text-4xl font-bold text-white mt-2 max-w-2xl">
          Ship, review, and discover developer projects on Cloudflare’s edge.
        </h1>
        <p className="text-slate-300 mt-3 max-w-2xl text-sm md:text-base">
          Structured multi-axis reviews, instant GitHub repo import, API proxy gateway, and
          full-text search powered by D1 FTS5.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="/projects"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
          >
            Browse Projects
          </a>
          <a
            href={user ? "/studio/new" : "/signup"}
            className="px-5 py-2.5 rounded-xl text-sm font-medium bg-slate-800 text-white hover:bg-slate-700 transition"
          >
            {user ? "Publish a Project" : "Create Account"}
          </a>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-semibold text-white">Trending Projects</h2>
          <a href="/projects?sort=trending" className="text-sm text-emerald-400 hover:underline">
            View all →
          </a>
        </div>
        {trending.length === 0 ? (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center text-slate-400">
            No published projects yet. Be the first to publish one in the Studio.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trending.map((p) => (
              <ProjectCard project={p} />
            ))}
          </div>
        )}
      </section>
    </Layout>
  );
});

feedPageRoutes.get("/projects", async (c) => {
  const user = c.get("auth")?.user ?? null;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;
  const q = (c.req.query("q") ?? "").trim();
  const tag = c.req.query("tag") ?? undefined;
  const category = c.req.query("category") ?? undefined;
  const sortRaw = c.req.query("sort") ?? "trending";
  const sort =
    sortRaw === "newest" || sortRaw === "top_rated" || sortRaw === "most_discussed"
      ? sortRaw
      : "trending";

  const projects = q
    ? await searchProjectsFts(c.env.DB, q, 30)
    : await listPublicProjects(c.env.DB, { sort, tag, category, limit: 30 });

  return c.html(
    <Layout
      title="Explore Projects — Ghost"
      canonicalUrl={`${c.env.APP_URL}/projects`}
      user={user}
      unreadNotifications={unread}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Explore Projects</h1>
          <p className="text-sm text-slate-400">Filter by query, tag, category, or sort order.</p>
        </div>
        <form action="/projects" method="get" className="flex flex-wrap gap-2">
          <input
            type="text"
            name="q"
            value={q}
            placeholder="Search tools, stacks..."
            className="rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2 text-sm text-white"
          />
          <select
            name="sort"
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-sm text-white"
          >
            <option value="trending" selected={sort === "trending"}>
              Trending
            </option>
            <option value="newest" selected={sort === "newest"}>
              Newest
            </option>
            <option value="top_rated" selected={sort === "top_rated"}>
              Top Rated
            </option>
            <option value="most_discussed" selected={sort === "most_discussed"}>
              Most Discussed
            </option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-sm font-medium bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Filter
          </button>
        </form>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center text-slate-400">
          No matching projects found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((p) => (
            <ProjectCard project={p} />
          ))}
        </div>
      )}
    </Layout>
  );
});
