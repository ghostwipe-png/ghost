import type { FC } from "hono/jsx";
import { Layout, type NavUser } from "../components/Layout";

export interface AuditItem {
  id: string;
  actor_username: string;
  action: string;
  target_type: string;
  target_id: string;
  reason?: string | null;
  created_at: string;
}

export interface AdminConsoleProps {
  user: NavUser;
  unreadNotifications?: number;
  stats: {
    usersCount: number;
    projectsCount: number;
    openReportsCount: number;
    failedWebhooksCount: number;
    auditCount: number;
  };
  recentAudit: AuditItem[];
}

export const AdminConsole: FC<AdminConsoleProps> = ({
  user,
  unreadNotifications = 0,
  stats,
  recentAudit
}) => {
  return (
    <Layout
      title="Admin Control Plane — Ghost"
      description="Full platform governance, security controls, telemetry, and audit trail."
      user={user}
      unreadNotifications={unreadNotifications}
    >
      <div className="space-y-8">
        <section className="rounded-2xl bg-slate-900 p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Root Admin Control Plane
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
                Platform Command &amp; Security
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Manage users, roles, releases, webhooks, rate quotas, cache purges, and audit logs.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                id="admin-purge-cache-btn"
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
              >
                Purge Edge Cache
              </button>
              <a
                href="/admin/moderation"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition"
              >
                Moderation Queue
              </a>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="rounded-xl bg-slate-950 p-4">
              <div className="text-xs text-slate-400">Users</div>
              <div className="mt-1 text-xl font-bold text-white">{stats.usersCount}</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-4">
              <div className="text-xs text-slate-400">Projects</div>
              <div className="mt-1 text-xl font-bold text-white">{stats.projectsCount}</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-4">
              <div className="text-xs text-slate-400">Open Reports</div>
              <div className="mt-1 text-xl font-bold text-amber-300">{stats.openReportsCount}</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-4">
              <div className="text-xs text-slate-400">Failed Webhooks</div>
              <div className="mt-1 text-xl font-bold text-rose-300">
                {stats.failedWebhooksCount}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 p-4">
              <div className="text-xs text-slate-400">Audit Events</div>
              <div className="mt-1 text-xl font-bold text-emerald-300">{stats.auditCount}</div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form id="admin-user-control-form" className="rounded-2xl bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-bold text-white">User Role &amp; Access Control</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                name="target_username"
                placeholder="Target username (e.g. dev_user)"
                required
                className="rounded-xl px-3.5 py-2.5 text-sm"
              />
              <select name="role" className="rounded-xl px-3.5 py-2.5 text-sm">
                <option value="user">Role: user</option>
                <option value="moderator">Role: moderator</option>
                <option value="admin">Role: admin</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select name="status" className="rounded-xl px-3.5 py-2.5 text-sm">
                <option value="active">Status: active</option>
                <option value="suspended">Status: suspended</option>
                <option value="banned">Status: banned</option>
              </select>
              <input
                type="text"
                name="reason"
                placeholder="Audit reason (required)"
                required
                className="rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition cursor-pointer"
            >
              Apply User Policy
            </button>
            <p id="admin-user-result" className="text-xs text-slate-400" />
          </form>

          <form id="admin-killswitch-form" className="rounded-2xl bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-bold text-white">Runtime Kill-Switches &amp; Quotas</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select name="control_key" className="rounded-xl px-3.5 py-2.5 text-sm">
                <option value="registrations_enabled">Signups Enabled</option>
                <option value="publishing_enabled">Project Publishing Enabled</option>
                <option value="webhooks_enabled">Webhook Dispatch Enabled</option>
                <option value="strict_rate_limits">Strict Rate Limits</option>
              </select>
              <select name="enabled" className="rounded-xl px-3.5 py-2.5 text-sm">
                <option value="true">State: Enabled / Active</option>
                <option value="false">State: Paused / Disabled</option>
              </select>
            </div>
            <input
              type="text"
              name="reason"
              placeholder="Change reason for audit log"
              required
              className="w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition cursor-pointer"
            >
              Update Platform Control
            </button>
            <p id="admin-control-result" className="text-xs text-slate-400" />
          </form>

          <form id="admin-project-control-form" className="rounded-2xl bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-bold text-white">Project Governance &amp; Rollback</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                name="slug"
                placeholder="Project slug (e.g. ghost-platform)"
                required
                className="rounded-xl px-3.5 py-2.5 text-sm"
              />
              <select name="action" className="rounded-xl px-3.5 py-2.5 text-sm">
                <option value="feature">Feature Project</option>
                <option value="unfeature">Unfeature Project</option>
                <option value="publish">Publish Project</option>
                <option value="hide">Hide Project</option>
                <option value="archive">Archive Project</option>
                <option value="rollback">Rollback Version</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                name="target_version"
                placeholder="Target version (for rollback, e.g. 1.2.0)"
                className="rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                name="reason"
                placeholder="Audit reason (required)"
                required
                className="rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition cursor-pointer"
            >
              Execute Project Action
            </button>
            <p id="admin-project-result" className="text-xs text-slate-400" />
          </form>

          <div className="rounded-2xl bg-slate-900 p-6 space-y-5">
            <form id="admin-webhook-replay-form" className="space-y-3">
              <h2 className="text-base font-bold text-white">Webhooks &amp; Rate Quotas</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  name="endpoint_id"
                  placeholder="Webhook endpoint ID (optional)"
                  className="rounded-xl px-3.5 py-2 text-sm"
                />
                <input
                  type="number"
                  name="limit"
                  min="1"
                  max="100"
                  value="25"
                  className="rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                name="reason"
                placeholder="Replay reason"
                required
                className="w-full rounded-xl px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition cursor-pointer"
              >
                Replay Failed Webhooks
              </button>
            </form>

            <form id="admin-quota-reset-form" className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  name="scope_key"
                  placeholder="Rate quota scope key (e.g. api:user_123)"
                  required
                  className="rounded-xl px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  name="reason"
                  placeholder="Quota reset reason"
                  required
                  className="rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 transition cursor-pointer"
              >
                Reset Rate Quota
              </button>
            </form>

            <p id="admin-ops-result" className="text-xs text-slate-400" />
          </div>
        </div>

        <section className="rounded-2xl bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Immutable Admin Audit Log</h2>
            <span className="text-xs text-slate-400">Latest {recentAudit.length} events</span>
          </div>

          <div className="space-y-2.5">
            {recentAudit.length === 0 ? (
              <div className="rounded-xl bg-slate-950 p-4 text-xs text-slate-400">
                No admin actions recorded yet.
              </div>
            ) : (
              recentAudit.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-slate-950 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-200">
                      @{item.actor_username} <span className="text-emerald-400">{item.action}</span>{" "}
                      <span className="text-slate-400">
                        ({item.target_type}:{item.target_id})
                      </span>
                    </div>
                    {item.reason && <div className="text-slate-400">Reason: {item.reason}</div>}
                  </div>
                  <div className="text-slate-500 shrink-0">{item.created_at}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </Layout>
  );
};
