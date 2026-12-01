import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listPublicProjects } from "../../db/queries/projects";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import type { AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

const CATEGORIES = [
  "all",
  "general",
  "cli-tools",
  "web-apps",
  "developer-tools",
  "ai-ml",
  "databases",
  "security",
  "apis-sdks"
] as const;

type SortOption = "trending" | "newest" | "top_rated" | "most_discussed";

function parseSort(raw: string | undefined): SortOption {
  if (raw === "newest" || raw === "top_rated" || raw === "most_discussed") return raw;
  return "trending";
}

export const projectsBrowsePageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

projectsBrowsePageRoutes.get("/projects", async (c) => {
  const user = c.get("auth")?.user;
  const unread = user ? await getUnreadNotificationCount(c.env.DB, user.id) : 0;
  const rawCategory = (c.req.query("category") || "all").toLowerCase();
  const category =
    CATEGORIES.includes(rawCategory as (typeof CATEGORIES)[number]) && rawCategory !== "all"
      ? rawCategory
      : undefined;
  const sort = parseSort(c.req.query("sort"));
  const projects = await listPublicProjects(c.env.DB, { category, sort, limit: 30 });

  return c.html(
    <Layout title="Browse Projects — Ghost" user={user} unreadNotifications={unread}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Projects Directory</h1>
          <p className="text-sm text-slate-400">
            Filter by category or sort by trending, newest, or top rated.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              ["trending", "Trending"],
              ["newest", "Newest"],
              ["top_rated", "Top Rated"],
              ["most_discussed", "Most Discussed"]
            ] as const
          ).map(([key, label]) => (
            <a
              href={`/projects?${category ? `category=${category}&` : ""}sort=${key}`}
              className={`px-3 py-1.5 rounded-lg border ${
                sort === key
                  ? "bg-emerald-500 text-slate-950 border-emerald-500 font-semibold"
                  : "bg-slate-900 text-slate-300 border-slate-700"
              }`}
            >
              {label}
            </a>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {CATEGORIES.map((cat) => {
          const active = (category ?? "all") === cat;
          const href =
            cat === "all" ? `/projects?sort=${sort}` : `/projects?category=${cat}&sort=${sort}`;
          return (
            <a
              href={href}
              className={`px-3 py-1.5 rounded-xl text-xs border ${
                active
                  ? "bg-slate-800 text-emerald-400 border-emerald-500/40 font-medium"
                  : "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
              }`}
            >
              {cat}
            </a>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((p) => (
          <a
            href={`/projects/${p.slug}`}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-5 hover:border-slate-600 transition flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {p.category}
                </span>
                <span>v{p.version}</span>
              </div>
              <h2 className="font-semibold text-white text-base">{p.title}</h2>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{p.tagline}</p>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 mt-4 pt-3 border-t border-slate-800/80">
              <span>♥ {p.like_count}</span>
              <span>👁 {p.view_count}</span>
              <span>{p.created_at.slice(0, 10)}</span>
            </div>
          </a>
        ))}
      </div>
    </Layout>
  );
});
