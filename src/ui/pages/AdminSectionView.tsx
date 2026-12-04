import type { AdminUserRow } from "../../services/adminSectionService";

export interface AdminSectionProps {
  viewer: { username: string; email: string };
  isSuperAdmin: boolean;
  filterStatus: "all" | "active" | "suspended" | "banned";
  users: AdminUserRow[];
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    category: string;
    pinned: number;
    is_active: number;
    created_by: string;
    created_at: string;
  }>;
  reviews: Array<Record<string, unknown>>;
  threads: Array<{
    id: string;
    title: string;
    body: string;
    category: string;
    is_open: number;
    is_pinned: number;
    author_username: string;
    created_at: string;
  }>;
}

export function AdminSectionView(props: AdminSectionProps) {
  const { viewer, isSuperAdmin, filterStatus, users, announcements, reviews, threads } = props;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/90 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
            Admin Section
          </span>
          <div>
            <h1 className="text-lg font-bold text-white">Platform Command & Governance</h1>
            <p className="text-xs text-slate-400">
              Signed in as {viewer.email} ({viewer.username})
              {isSuperAdmin ? " · Root Super Admin" : " · Delegated Admin"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <a href="#users" className="rounded-lg bg-slate-800 px-3 py-1.5 hover:bg-slate-700">
            Users ({users.length})
          </a>
          <a
            href="#announcements"
            className="rounded-lg bg-slate-800 px-3 py-1.5 hover:bg-slate-700"
          >
            Board Notices ({announcements.length})
          </a>
          <a href="#reviews" className="rounded-lg bg-slate-800 px-3 py-1.5 hover:bg-slate-700">
            Reviews ({reviews.length})
          </a>
          <a href="#forums" className="rounded-lg bg-slate-800 px-3 py-1.5 hover:bg-slate-700">
            Forums ({threads.length})
          </a>
          <a
            href="/"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
          >
            User Board
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 p-6">
        {/* 1. ALL USERS & ACCOUNT STATES */}
        <section id="users" className="rounded-2xl bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Accounts & User Directory</h2>
              <p className="text-xs text-slate-400">
                Inspect all accounts or filter by active, suspended, and banned states.
              </p>
            </div>
            <div className="flex gap-2 text-xs">
              {(["all", "active", "suspended", "banned"] as const).map((st) => (
                <a
                  key={st}
                  href={`/admin?status=${st}`}
                  className={`rounded-lg px-3 py-1.5 capitalize ${
                    filterStatus === st
                      ? "bg-emerald-500 text-slate-950 font-semibold"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {st}
                </a>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Provider</th>
                  <th className="py-2">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-semibold text-white">@{u.username}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{u.email}</td>
                    <td className="py-2.5 pr-4">{u.role}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded px-2 py-0.5 font-medium ${
                          u.status === "active"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : u.status === "suspended"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400">{u.auth_provider ?? "password"}</td>
                    <td className="py-2.5 flex gap-2">
                      <button
                        type="button"
                        data-username={u.username}
                        data-role={u.role}
                        data-status="active"
                        onclick="window.adminSetUserStatus && window.adminSetUserStatus(this)"
                        className="rounded bg-slate-800 px-2.5 py-1 hover:bg-emerald-600 hover:text-white cursor-pointer"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        data-username={u.username}
                        data-role={u.role}
                        data-status="suspended"
                        onclick="window.adminSetUserStatus && window.adminSetUserStatus(this)"
                        className="rounded bg-slate-800 px-2.5 py-1 hover:bg-amber-600 hover:text-white cursor-pointer"
                      >
                        Suspend
                      </button>
                      <button
                        type="button"
                        data-username={u.username}
                        data-role={u.role}
                        data-status="banned"
                        onclick="window.adminSetUserStatus && window.adminSetUserStatus(this)"
                        className="rounded bg-slate-800 px-2.5 py-1 hover:bg-rose-600 hover:text-white cursor-pointer"
                      >
                        Block / Ban
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 2. PUSH ANNOUNCEMENTS & NOTIFICATIONS TO MAIN BOARD */}
        <section id="announcements" className="rounded-2xl bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-bold text-white">
            Push Announcements & Notifications to Main Users Board
          </h2>
          <form id="announcement-form" className="grid gap-3 md:grid-cols-3">
            <input
              name="title"
              required
              placeholder="Announcement or notification title"
              className="rounded-xl bg-slate-800 px-3.5 py-2 text-sm text-white placeholder-slate-400"
            />
            <select
              name="category"
              className="rounded-xl bg-slate-800 px-3.5 py-2 text-sm text-white"
            >
              <option value="announcement">Announcement</option>
              <option value="notification">Board Notification</option>
              <option value="alert">Important Alert</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Publish to Board
            </button>
            <textarea
              name="body"
              required
              rows={2}
              placeholder="Message shown on the main users board..."
              className="md:col-span-3 rounded-xl bg-slate-800 px-3.5 py-2 text-sm text-white placeholder-slate-400"
            />
          </form>

          <div className="space-y-2 pt-2">
            {announcements.map((a) => (
              <div key={a.id} className="rounded-xl bg-slate-800/70 p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="uppercase font-semibold text-emerald-300">{a.category}</span>
                  <span>
                    by @{a.created_by} · {a.created_at}
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold text-white">{a.title}</div>
                <p className="mt-0.5 text-xs text-slate-300">{a.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. REVIEWS */}
        <section id="reviews" className="rounded-2xl bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Platform & Project Reviews</h2>
          {reviews.length === 0 ? (
            <p className="text-xs text-slate-400">No reviews recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {reviews.map((rev, idx) => (
                <div
                  key={String(rev.id ?? idx)}
                  className="rounded-xl bg-slate-800/70 p-3.5 text-xs"
                >
                  <div className="flex justify-between text-slate-400">
                    <span>
                      Target:{" "}
                      <strong className="text-white">
                        {String(rev.target_id ?? rev.project_id ?? "item")}
                      </strong>
                    </span>
                    <span>Rating: {String(rev.rating ?? "—")}</span>
                  </div>
                  <p className="mt-1 text-slate-200">
                    {String(rev.comment ?? rev.body ?? JSON.stringify(rev))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. FORUMS & DISCUSSIONS */}
        <section id="forums" className="rounded-2xl bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Forums & Discussions</h2>
          <form id="forum-form" className="grid gap-3 md:grid-cols-3">
            <input
              name="title"
              required
              placeholder="New discussion / forum topic title"
              className="rounded-xl bg-slate-800 px-3.5 py-2 text-sm text-white placeholder-slate-400"
            />
            <input
              name="category"
              defaultValue="general"
              placeholder="Category (e.g. general, feedback, release)"
              className="rounded-xl bg-slate-800 px-3.5 py-2 text-sm text-white placeholder-slate-400"
            />
            <button
              type="submit"
              className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              Open Discussion
            </button>
            <textarea
              name="body"
              required
              rows={2}
              placeholder="Opening prompt or discussion details..."
              className="md:col-span-3 rounded-xl bg-slate-800 px-3.5 py-2 text-sm text-white placeholder-slate-400"
            />
          </form>

          <div className="space-y-2 pt-2">
            {threads.map((t) => (
              <div key={t.id} className="rounded-xl bg-slate-800/70 p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="text-sky-300 font-semibold">
                    [{t.category}] {t.is_open ? "Open" : "Closed"}
                  </span>
                  <span>
                    by @{t.author_username} · {t.created_at}
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold text-white">{t.title}</div>
                <p className="mt-0.5 text-xs text-slate-300">{t.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
