import { Hono } from "hono";
import type { Env } from "../../../env.d";
import {
  findUserByUsername,
  softDeleteUser,
  toPublicUser,
  updateUserProfile
} from "../../../db/queries/users";
import { getFollowCounts, isFollowingUser, toggleFollowUser } from "../../../db/queries/follows";
import { listProjectsByOwner } from "../../../db/queries/projects";
import { randomUuid } from "../../../lib/crypto";
import { badRequest, notFound } from "../../../lib/errors";
import { nowIso } from "../../../lib/time";
import { updateProfileSchema } from "../../../lib/validators";
import { requireAuth, type AuthContext } from "../../../middleware/auth";
import { notifyUser } from "../../../services/notifications";
import { serializeProjectDto } from "./projects";

export const usersRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

usersRoutes.get("/:username", async (c) => {
  const username = c.req.param("username");
  const user = await findUserByUsername(c.env.DB, username);
  if (!user) throw notFound("User not found");

  const followCounts = await getFollowCounts(c.env.DB, user.id);
  const publicProjects = await listProjectsByOwner(c.env.DB, user.id, false);
  const viewer = c.get("auth")?.user;
  const following = viewer ? await isFollowingUser(c.env.DB, viewer.id, user.id) : false;

  return c.json({
    profile: {
      ...toPublicUser(user),
      stats: {
        public_projects: publicProjects.length,
        followers: followCounts.followers,
        following: followCounts.following
      }
    },
    following
  });
});

usersRoutes.get("/:username/projects", async (c) => {
  const username = c.req.param("username");
  const user = await findUserByUsername(c.env.DB, username);
  if (!user) throw notFound("User not found");

  const projects = await listProjectsByOwner(c.env.DB, user.id, false);
  return c.json({
    items: projects.map(serializeProjectDto)
  });
});

usersRoutes.post("/:username/follow", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const target = await findUserByUsername(c.env.DB, c.req.param("username"));
  if (!target) throw notFound("User not found");
  if (target.id === auth.user.id) {
    throw badRequest("You cannot follow yourself");
  }

  const res = await toggleFollowUser(c.env.DB, {
    id: randomUuid(),
    followerId: auth.user.id,
    followingId: target.id,
    now: nowIso()
  });

  if (res.following) {
    await notifyUser(c.env.DB, {
      recipientUserId: target.id,
      actorUserId: auth.user.id,
      type: "follow",
      targetType: "user",
      targetId: target.id,
      payload: { follower_username: auth.user.username }
    });
  }

  return c.json(res);
});

usersRoutes.patch("/me", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  const raw = await c.req.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(raw);
  if (!parsed.success) {
    throw badRequest("Invalid profile update", parsed.error.flatten());
  }

  const now = nowIso();
  await updateUserProfile(c.env.DB, auth.user.id, {
    displayName: parsed.data.display_name,
    bio: parsed.data.bio,
    website: parsed.data.website ?? null,
    location: parsed.data.location ?? null,
    avatarUrl: parsed.data.avatar_url ?? null,
    now
  });

  const updated = await findUserByUsername(c.env.DB, auth.user.username);
  return c.json({ user: updated ? toPublicUser(updated) : null });
});

usersRoutes.delete("/me", requireAuth, async (c) => {
  const auth = c.get("auth")!;
  await softDeleteUser(c.env.DB, auth.user.id, nowIso());
  return c.json({ deleted: true });
});
