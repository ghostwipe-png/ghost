import { Hono } from "hono";
import type { Env } from "../../env.d";
import { getUserGitHubConnection, type GitHubRepoSummary } from "../api/v1/github-repos";
import { getUnreadNotificationCount } from "../../db/queries/notifications";
import { requireAuth, type AuthContext } from "../../middleware/auth";
import { Layout } from "../../ui/components/Layout";
import { GitHubReposSection } from "../../ui/components/GitHubReposSection";

export const githubReposPageRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

githubReposPageRoutes.get("/studio/github", requireAuth, async (c) => {
  const user = c.get("auth")!.user;
  const unread = await getUnreadNotificationCount(c.env.DB, user.id);
  const conn = await getUserGitHubConnection(c.env.KV, user.id);

  let repos: GitHubRepoSummary[] = [];
  if (conn) {
    const cached = await c.env.KV.get(`github:repos:${user.id}`);
    if (cached) {
      repos = JSON.parse(cached) as GitHubRepoSummary[];
    }
  }

  return c.html(
    <Layout title="GitHub Repositories — Ghost Studio" user={user} unreadNotifications={unread}>
      <div className="max-w-5xl mx-auto space-y-6">
        <GitHubReposSection connectedLogin={conn?.login ?? null} initialRepos={repos} />
      </div>
    </Layout>
  );
});
