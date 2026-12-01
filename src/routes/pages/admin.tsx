import { Hono } from "hono";
import type { Env } from "../../env.d";
import { listReports } from "../../db/queries/reports";
import { requireRole, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";

export const adminPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

adminPageRoutes.get("/admin/moderation", requireRole("moderator", "admin"), async (c) => {
  const viewer = c.get("auth")!.user;
  const reports = await listReports(c.env.DB, { status: "pending", limit: 50 });

  return c.html(
    <Layout title="Moderation Queue — Ghost" user={viewer}>
      <h1 className="text-2xl font-bold text-white mb-6">Pending Moderation Reports</h1>
      <div className="space-y-3">
        {reports.length === 0 ? (
          <p className="text-sm text-slate-500">No pending reports.</p>
        ) : (
          reports.map((r) => (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-white">
                  {r.target_type} ({r.target_id}) —{" "}
                  <span className="text-amber-300">{r.reason}</span>
                </div>
                {r.note && <p className="text-xs text-slate-400 mt-1">{r.note}</p>}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onclick={`fetch('/api/admin/reports/${r.id}/resolve',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest'},body:JSON.stringify({status:'dismissed',action:'none',reason:'Dismissed in queue'})}).then(()=>location.reload())`}
                  className="px-3 py-1.5 rounded-lg text-xs bg-slate-800 text-slate-200 hover:bg-slate-700"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onclick={`fetch('/api/admin/reports/${r.id}/resolve',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest'},body:JSON.stringify({status:'actioned',action:'soft_delete_target',reason:'Actioned in queue'})}).then(()=>location.reload())`}
                  className="px-3 py-1.5 rounded-lg text-xs bg-rose-600 text-white hover:bg-rose-500"
                >
                  Soft Delete Target
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </Layout>
  );
});
