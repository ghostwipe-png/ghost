import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Env } from "../../env.d";
import { isSuperAdminEmail, requireAdmin, type AdminUser } from "../../middleware/adminGuard";
import { AdminLayout, type AdminSectionTab } from "../../ui/components/AdminLayout";
import {
  listBoardAnnouncements,
  listForumThreadsForAdmin,
  listReviewsForAdmin,
  listUsersForAdmin,
  type UserFilterStatus
} from "../../services/adminSectionService";
import { getPlatformControls, getRecentAuditLogs } from "../../services/adminService";

export const adminPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { user?: AdminUser; isSuperAdmin?: boolean };
}>();

const VALID_TABS: AdminSectionTab[] = [
  "users",
  "announcements",
  "reviews",
  "forums",
  "controls",
  "audit"
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case "active":
      return "bg-emerald-500/15 text-emerald-300";
    case "suspended":
      return "bg-amber-500/15 text-amber-300";
    case "banned":
      return "bg-rose-500/15 text-rose-300";
    default:
      return "bg-slate-800 text-slate-300";
  }
}

function roleBadgeClass(role: string): string {
  switch (role) {
    case "admin":
      return "bg-teal-500/15 text-teal-300";
    case "moderator":
      return "bg-sky-500/15 text-sky-300";
    default:
      return "bg-slate-800/90 text-slate-300";
  }
}

adminPageRoutes.get("/admin/login", (c) => {
  const err = c.req.query("error") ?? "";
  return c.html(
    <html lang="en" className="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex,nofollow" />
        <title>Admin Sign In — Ghost</title>
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body className="min-h-screen bg-[#060911] text-slate-100 antialiased flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 p-8 shadow-2xl shadow-black/50">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Restricted Access
          </span>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">Ghost Admin Console</h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Authenticate with your authorized Google workspace account to manage users, board
            announcements, reviews, and community threads.
          </p>

          {err ? (
            <div className="mt-5 rounded-2xl bg-rose-500/15 px-4 py-3 text-xs font-medium text-rose-200">
              Access denied ({err}). Please sign in with an authorized admin Google account.
            </div>
          ) : null}

          <a
            href="/api/v1/auth/google?next=/admin"
            className="mt-6 flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-300 px-5 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:brightness-105 active:scale-[0.99] transition"
          >
            Continue with Google
          </a>

          <div className="mt-6 text-center">
            <a href="/projects" className="text-xs font-medium text-slate-400 hover:text-slate-200">
              ← Return to Ghost Platform
            </a>
          </div>
        </div>
      </body>
    </html>
  );
});

adminPageRoutes.get("/admin/moderation", (c) => {
  return c.redirect("/admin?tab=forums", 302);
});

adminPageRoutes.get("/admin", requireAdmin(), async (c) => {
  const viewer = c.get("user") as AdminUser;
  const isSuperAdmin = Boolean(c.get("isSuperAdmin")) || isSuperAdminEmail(viewer.email);
  const csrfToken = getCookie(c, "__Host-ghost_csrf") ?? getCookie(c, "ghost_csrf") ?? "";

  const rawTab = c.req.query("tab") ?? "users";
  const activeTab: AdminSectionTab = VALID_TABS.includes(rawTab as AdminSectionTab)
    ? (rawTab as AdminSectionTab)
    : "users";

  const rawStatus = (c.req.query("status") ?? "all") as UserFilterStatus;
  const filterStatus: UserFilterStatus = ["all", "active", "suspended", "banned"].includes(
    rawStatus
  )
    ? rawStatus
    : "all";
  const queryText = c.req.query("q") ?? "";

  const [users, announcements, reviews, threads, controls, logs] = await Promise.all([
    listUsersForAdmin(c.env.DB, filterStatus, queryText, 100),
    listBoardAnnouncements(c.env.DB, 30),
    listReviewsForAdmin(c.env.DB, 50),
    listForumThreadsForAdmin(c.env.DB, 50),
    getPlatformControls(c.env.DB),
    getRecentAuditLogs(c.env.DB, 40)
  ]);

  const activeCount = users.filter((u) => u.status === "active").length;
  const suspendedCount = users.filter((u) => u.status === "suspended").length;
  const bannedCount = users.filter((u) => u.status === "banned").length;

  return c.html(
    <AdminLayout
      title="Admin Control Center"
      activeTab={activeTab}
      viewer={{ id: viewer.id, username: viewer.username, email: viewer.email }}
      isSuperAdmin={isSuperAdmin}
      csrfToken={csrfToken}
    >
      {/* KPI Metric Cards */}
      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl bg-slate-900/75 p-5 shadow-md shadow-black/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Directory Accounts
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-white">{users.length}</div>
          <div className="mt-1 text-xs text-slate-400">Matching current filter</div>
        </div>

        <div className="rounded-2xl bg-slate-900/75 p-5 shadow-md shadow-black/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Account Health
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-emerald-300">
              {activeCount} active
            </span>
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-300">
              {suspendedCount} susp
            </span>
            <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-rose-300">
              {bannedCount} ban
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900/75 p-5 shadow-md shadow-black/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Board Broadcasts
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-emerald-300">
            {announcements.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">Announcements & alerts</div>
        </div>

        <div className="rounded-2xl bg-slate-900/75 p-5 shadow-md shadow-black/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Community Activity
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-sky-300">
            {threads.length + reviews.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {threads.length} forums · {reviews.length} reviews
          </div>
        </div>
      </div>

      {/* USERS TAB */}
      {activeTab === "users" ? (
        <section className="rounded-3xl bg-slate-900/65 p-6 shadow-lg shadow-black/25 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-bold text-white">User Directory & Account Policy</h2>
              <p className="text-xs text-slate-400">
                Filter accounts, assign roles, revoke sessions, or enforce status changes
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form method="get" action="/admin" className="flex items-center gap-1.5">
                <input type="hidden" name="tab" value="users" />
                <input type="hidden" name="status" value={filterStatus} />
                <input
                  type="search"
                  name="q"
                  value={queryText}
                  placeholder="Search user or email..."
                  className="rounded-xl bg-slate-950/90 px-3.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Search
                </button>
              </form>

              <a
                href="/api/v1/admin/export/users"
                className="rounded-xl bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
              >
                Export CSV
              </a>

              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-950/80 p-1">
                {(["all", "active", "suspended", "banned"] as const).map((st) => {
                  const selected = filterStatus === st;
                  return (
                    <a
                      key={st}
                      href={`/admin?tab=users&status=${st}${queryText ? `&q=${encodeURIComponent(queryText)}` : ""}`}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        selected
                          ? "bg-emerald-400 text-slate-950 shadow-sm"
                          : "text-slate-400 hover:bg-slate-900 hover:text-white"
                      }`}
                    >
                      {st}
                    </a>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl bg-slate-950/60">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-900/70">
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Policy & Sessions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {users.map((u) => {
                  const lockedRoot = isSuperAdminEmail(u.email);
                  return (
                    <tr key={u.id} className="hover:bg-slate-900/45 transition">
                      <td className="px-4 py-3.5 font-semibold text-white">@{u.username}</td>
                      <td className="px-4 py-3.5 text-slate-300">{u.email}</td>
                      <td className="px-4 py-3.5">
                        {lockedRoot ? (
                          <span className="inline-flex rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                            root super-admin
                          </span>
                        ) : (
                          <select
                            aria-label={`Role for ${u.username}`}
                            onchange={`adminChangeRole('${u.username}', this.value, '${u.status}')`}
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold bg-slate-900 ${roleBadgeClass(u.role)}`}
                          >
                            <option value="user" selected={u.role === "user"}>
                              user
                            </option>
                            <option value="moderator" selected={u.role === "moderator"}>
                              moderator
                            </option>
                            <option value="admin" selected={u.role === "admin"}>
                              admin
                            </option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(u.status)}`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onclick={`adminUpdateUser('${u.username}','${u.role}','active')`}
                            className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition cursor-pointer"
                          >
                            Activate
                          </button>
                          <button
                            type="button"
                            onclick={`adminUpdateUser('${u.username}','${u.role}','suspended')`}
                            className="rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500 hover:text-slate-950 transition cursor-pointer"
                          >
                            Suspend
                          </button>
                          <button
                            type="button"
                            onclick={`adminUpdateUser('${u.username}','${u.role}','banned')`}
                            className="rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500 hover:text-white transition cursor-pointer"
                          >
                            Block
                          </button>
                          <button
                            type="button"
                            onclick={`adminRevokeSessions('${u.username}')`}
                            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition cursor-pointer"
                          >
                            Logout All
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* ANNOUNCEMENTS TAB */}
      {activeTab === "announcements" ? (
        <section className="rounded-3xl bg-slate-900/65 p-6 shadow-lg shadow-black/25 space-y-6">
          <div>
            <h2 className="text-base font-bold text-white">Board Announcements & Notifications</h2>
            <p className="text-xs text-slate-400">
              Publish updates, pin key notices, or broadcast urgent alerts
            </p>
          </div>

          <form
            onsubmit="return adminPostAnnouncement(event)"
            className="rounded-2xl bg-slate-950/70 p-5 grid gap-3.5 md:grid-cols-4"
          >
            <input
              id="ann-title"
              required
              placeholder="Headline or title"
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            />
            <select
              id="ann-category"
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            >
              <option value="announcement">Announcement</option>
              <option value="notification">Notification</option>
              <option value="alert">Alert</option>
            </select>
            <label className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 cursor-pointer">
              <input id="ann-pinned" type="checkbox" className="rounded accent-emerald-400" />
              Pin to top of board
            </label>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md shadow-emerald-500/15 hover:brightness-105 transition cursor-pointer"
            >
              Publish to Board
            </button>
            <textarea
              id="ann-body"
              required
              rows={3}
              placeholder="Write the message to broadcast to users..."
              className="md:col-span-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            />
          </form>

          <div className="space-y-3">
            {announcements.length === 0 ? (
              <div className="rounded-2xl bg-slate-950/50 p-6 text-center text-xs text-slate-400">
                No announcements published yet.
              </div>
            ) : (
              announcements.map((a) => (
                <article
                  key={a.id}
                  className="rounded-2xl bg-slate-950/65 p-5 hover:bg-slate-950/90 transition"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        {a.category}
                      </span>
                      {a.pinned ? (
                        <span className="rounded-md bg-teal-500/15 px-2 py-0.5 text-[10px] font-bold text-teal-300">
                          PINNED
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onclick={`adminTogglePin('${a.id}', ${!a.pinned})`}
                        className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        {a.pinned ? "Unpin" : "Pin"}
                      </button>
                      <span className="text-[11px] text-slate-500">{a.created_at}</span>
                    </div>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-white">{a.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{a.body}</p>
                </article>
              ))
            )}
          </div>
        </section>
      ) : null}

      {/* REVIEWS TAB */}
      {activeTab === "reviews" ? (
        <section className="rounded-3xl bg-slate-900/65 p-6 shadow-lg shadow-black/25 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">User & Project Reviews</h2>
            <p className="text-xs text-slate-400">
              Inspect community ratings and written feedback across projects
            </p>
          </div>

          {reviews.length === 0 ? (
            <div className="rounded-2xl bg-slate-950/50 p-6 text-center text-xs text-slate-400">
              No reviews submitted yet.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {reviews.map((r, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-slate-950/65 p-5 hover:bg-slate-950/90 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                      ★ {String(r.rating ?? "N/A")}
                    </span>
                    <span className="text-[11px] text-slate-500">{String(r.created_at ?? "")}</span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-200">
                    {String(r.comment ?? r.body ?? "")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* FORUMS TAB */}
      {activeTab === "forums" ? (
        <section className="rounded-3xl bg-slate-900/65 p-6 shadow-lg shadow-black/25 space-y-6">
          <div>
            <h2 className="text-base font-bold text-white">Forums & Open Discussions</h2>
            <p className="text-xs text-slate-400">
              Open new discussion threads, pin highlights, or lock/reopen topics
            </p>
          </div>

          <form
            onsubmit="return adminPostForum(event)"
            className="rounded-2xl bg-slate-950/70 p-5 grid gap-3.5 md:grid-cols-3"
          >
            <input
              id="forum-title"
              required
              placeholder="Discussion topic title"
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
            />
            <input
              id="forum-category"
              value="general"
              placeholder="Category"
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
            />
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md shadow-sky-500/15 hover:brightness-105 transition cursor-pointer"
            >
              Open Discussion
            </button>
            <textarea
              id="forum-body"
              required
              rows={3}
              placeholder="Context, questions, or guidelines for this discussion..."
              className="md:col-span-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
            />
          </form>

          <div className="space-y-3">
            {threads.length === 0 ? (
              <div className="rounded-2xl bg-slate-950/50 p-6 text-center text-xs text-slate-400">
                No forum threads started yet.
              </div>
            ) : (
              threads.map((t) => (
                <article
                  key={t.id}
                  className="rounded-2xl bg-slate-950/65 p-5 hover:bg-slate-950/90 transition"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        {t.category}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          t.is_open
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {t.is_open ? "OPEN" : "LOCKED"}
                      </span>
                      {t.is_pinned ? (
                        <span className="rounded-md bg-teal-500/15 px-2 py-0.5 text-[10px] font-bold text-teal-300">
                          PINNED
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onclick={`adminModerateThread('${t.id}', { is_pinned: ${!t.is_pinned} })`}
                        className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        {t.is_pinned ? "Unpin" : "Pin"}
                      </button>
                      <button
                        type="button"
                        onclick={`adminModerateThread('${t.id}', { is_open: ${!t.is_open} })`}
                        className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        {t.is_open ? "Lock" : "Reopen"}
                      </button>
                    </div>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-white">{t.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{t.body}</p>
                  <div className="mt-2 text-[11px] text-slate-500">
                    by @{t.author_username} · {t.created_at}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      ) : null}

      {/* CONTROLS TAB */}
      {activeTab === "controls" ? (
        <section className="rounded-3xl bg-slate-900/65 p-6 shadow-lg shadow-black/25 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">
              Live Platform Controls & Kill Switches
            </h2>
            <p className="text-xs text-slate-400">
              Toggle platform capabilities immediately with mandatory audit logging
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {controls.map((ctrl) => (
              <div
                key={ctrl.key}
                className="flex items-center justify-between gap-4 rounded-2xl bg-slate-950/75 p-4"
              >
                <div>
                  <div className="font-mono text-xs font-bold text-white">{ctrl.key}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {ctrl.reason || "No recent reason recorded"}
                  </div>
                </div>
                <button
                  type="button"
                  onclick={`adminToggleControl('${ctrl.key}', ${!ctrl.enabled})`}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    ctrl.enabled
                      ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {ctrl.enabled ? "ENABLED" : "DISABLED"}
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* AUDIT TAB */}
      {activeTab === "audit" ? (
        <section className="rounded-3xl bg-slate-900/65 p-6 shadow-lg shadow-black/25 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Admin Audit Trail</h2>
              <p className="text-xs text-slate-400">
                Chronological record of administrative mutations
              </p>
            </div>
            <a
              href="/api/v1/admin/export/audit"
              className="rounded-xl bg-slate-800/90 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
            >
              Export Audit CSV
            </a>
          </div>

          <div className="space-y-2">
            {logs.map((l, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-950/65 px-4 py-3 text-xs"
              >
                <div>
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                    {l.action}
                  </span>{" "}
                  <span className="text-slate-300">
                    by <strong className="text-white">@{l.actor_username}</strong> →{" "}
                    <span className="font-mono text-slate-400">
                      {l.target_type}:{l.target_id}
                    </span>
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">{l.created_at}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <script
        dangerouslySetInnerHTML={{
          __html: `
            function getCsrf() {
              const m = document.querySelector('meta[name="csrf-token"]');
              return m ? m.getAttribute('content') || '' : '';
            }
            async function adminUpdateUser(username, role, status) {
              const reason = prompt('Reason for setting @' + username + ' to ' + status + ':', 'Admin policy action');
              if (!reason) return;
              const res = await fetch('/api/v1/admin/users/policy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ target_username: username, role, status, reason })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
            }
            async function adminChangeRole(username, role, status) {
              const reason = prompt('Reason for setting @' + username + ' role to ' + role + ':', 'Role assignment');
              if (!reason) return location.reload();
              const res = await fetch('/api/v1/admin/users/policy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ target_username: username, role, status, reason })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
            }
            async function adminRevokeSessions(username) {
              const reason = prompt('Reason for revoking all active sessions for @' + username + ':', 'Security session reset');
              if (!reason) return;
              const res = await fetch('/api/v1/admin/users/' + encodeURIComponent(username) + '/revoke-sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ reason })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              alert('Revoked ' + (data.revoked ?? 0) + ' session(s) for @' + username);
            }
            async function adminPostAnnouncement(e) {
              e.preventDefault();
              const title = document.getElementById('ann-title').value;
              const category = document.getElementById('ann-category').value;
              const pinned = Boolean(document.getElementById('ann-pinned')?.checked);
              const body = document.getElementById('ann-body').value;
              const res = await fetch('/api/v1/admin/announcements', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ title, category, pinned, body })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
              return false;
            }
            async function adminTogglePin(id, pinned) {
              const res = await fetch('/api/v1/admin/announcements/' + encodeURIComponent(id) + '/pin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ pinned })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
            }
            async function adminPostForum(e) {
              e.preventDefault();
              const title = document.getElementById('forum-title').value;
              const category = document.getElementById('forum-category').value;
              const body = document.getElementById('forum-body').value;
              const res = await fetch('/api/v1/admin/forums', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ title, category, body })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
              return false;
            }
            async function adminModerateThread(id, patch) {
              const res = await fetch('/api/v1/admin/forums/' + encodeURIComponent(id) + '/moderate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify(patch)
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
            }
            async function adminToggleControl(key, enabled) {
              const reason = prompt('Reason for toggling ' + key + ' to ' + (enabled ? 'ENABLED' : 'DISABLED') + ':', 'Platform control update');
              if (!reason) return;
              const res = await fetch('/api/v1/admin/controls', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrf() },
                body: JSON.stringify({ key, enabled, reason })
              });
              const data = await res.json();
              if (!res.ok) return alert(data.error || 'Failed');
              location.reload();
            }
          `
        }}
      />
    </AdminLayout>
  );
});
