import type { D1Database } from "@cloudflare/workers-types";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import type { Env } from "../../../env.d";
import { createSession } from "../../../auth/session";
import {
  getSessionCookieName,
  isSecureRequest,
  SESSION_TTL_DEFAULT_SEC
} from "../../../config/constants";
import { executeStmt, queryMany, queryOne } from "../../../db/client";
import { toPublicUser } from "../../../db/queries/users";
import { randomUuid } from "../../../lib/crypto";
import { hashClientIp } from "../../../lib/ip";
import { nowIso } from "../../../lib/time";
import type { AuthContext } from "../../../middleware/auth";
import {
  consumePasskeyChallenge,
  createPasskeyChallenge,
  parseAndValidateClientData,
  verifyPasskeyAssertionSignature
} from "../../../services/passkeys";

interface PasskeyRow {
  id: string;
  user_id: string;
  credential_id: string;
  public_key_spki: string;
  sign_count: number;
  device_label: string | null;
  created_at?: string;
  last_used_at?: string | null;
}

interface UserLookupRow {
  id: string;
  username: string;
  display_name: string;
  role: string;
}

export const passkeyAuthRoutes = new Hono<{
  Bindings: Env;
  Variables: { auth?: AuthContext };
}>();

function getKv(env: Env) {
  const rec = env as unknown as Record<string, unknown>;
  return (rec.KV as Parameters<typeof createPasskeyChallenge>[0]) ?? env.KV;
}

function getExpectedOrigin(c: { req: { url: string }; env: Env }): string {
  if (c.env.APP_URL && c.env.APP_URL.trim().length > 0) {
    return new URL(c.env.APP_URL).origin;
  }
  return new URL(c.req.url).origin;
}

async function listPasskeysForUser(db: D1Database, userId: string): Promise<PasskeyRow[]> {
  return queryMany<PasskeyRow>(
    db,
    `SELECT id, user_id, credential_id, public_key_spki, sign_count, device_label, created_at, last_used_at
     FROM user_passkeys
     WHERE user_id = ?
     ORDER BY created_at DESC`,
    [userId]
  );
}

async function findPasskeyByCredentialId(
  db: D1Database,
  credentialId: string
): Promise<PasskeyRow | null> {
  return queryOne<PasskeyRow>(
    db,
    `SELECT id, user_id, credential_id, public_key_spki, sign_count, device_label
     FROM user_passkeys
     WHERE credential_id = ?
     LIMIT 1`,
    [credentialId]
  );
}

passkeyAuthRoutes.get("/", async (c) => {
  const user = c.get("auth")?.user;
  if (!user) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Sign in required" } }, 401);
  }

  const keys = await listPasskeysForUser(c.env.DB, user.id);
  return c.json({
    passkeys: keys.map((k) => ({
      id: k.id,
      device_label: k.device_label ?? "Passkey",
      sign_count: k.sign_count,
      created_at: k.created_at ?? null,
      last_used_at: k.last_used_at ?? null
    }))
  });
});

passkeyAuthRoutes.delete("/:id", async (c) => {
  const user = c.get("auth")?.user;
  if (!user) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Sign in required" } }, 401);
  }

  const passkeyId = c.req.param("id");
  const existing = await queryOne<{ id: string }>(
    c.env.DB,
    `SELECT id FROM user_passkeys WHERE id = ? AND user_id = ? LIMIT 1`,
    [passkeyId, user.id]
  );

  if (!existing) {
    return c.json({ error: { code: "NOT_FOUND", message: "Passkey not found" } }, 404);
  }

  await executeStmt(c.env.DB, `DELETE FROM user_passkeys WHERE id = ? AND user_id = ?`, [
    passkeyId,
    user.id
  ]);

  return c.json({ ok: true, deleted: true, id: passkeyId });
});

passkeyAuthRoutes.post("/register/options", async (c) => {
  const user = c.get("auth")?.user;
  if (!user) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Sign in required" } }, 401);
  }

  const kv = getKv(c.env);
  const { challengeId, challenge } = await createPasskeyChallenge(kv, {
    kind: "registration",
    userId: user.id
  });
  const existing = await listPasskeysForUser(c.env.DB, user.id);

  return c.json({
    challengeId,
    publicKey: {
      challenge,
      rp: {
        name: "Ghost Platform",
        id: new URL(getExpectedOrigin(c)).hostname
      },
      user: {
        id: user.id,
        name: user.username,
        displayName: user.display_name
      },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred"
      },
      excludeCredentials: existing.map((k) => ({
        type: "public-key",
        id: k.credential_id
      })),
      timeout: 60000
    }
  });
});

passkeyAuthRoutes.post("/register/verify", async (c) => {
  const user = c.get("auth")?.user;
  if (!user) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Sign in required" } }, 401);
  }

  const body = (await c.req.json().catch(() => null)) as {
    challengeId?: string;
    credentialId?: string;
    publicKeySpki?: string;
    clientDataJSON?: string;
    deviceLabel?: string;
  } | null;

  if (!body?.challengeId || !body?.credentialId || !body?.publicKeySpki || !body?.clientDataJSON) {
    return c.json(
      { error: { code: "INVALID_INPUT", message: "Missing passkey registration fields" } },
      400
    );
  }

  const kv = getKv(c.env);
  const challengeRec = await consumePasskeyChallenge(kv, body.challengeId, "registration");
  if (!challengeRec || challengeRec.userId !== user.id) {
    return c.json(
      { error: { code: "INVALID_CHALLENGE", message: "Passkey challenge expired or invalid" } },
      400
    );
  }

  const clientCheck = parseAndValidateClientData({
    clientDataJsonB64Url: body.clientDataJSON,
    expectedType: "webauthn.create",
    expectedChallenge: challengeRec.challenge,
    expectedOrigin: getExpectedOrigin(c)
  });

  if (!clientCheck.ok) {
    return c.json({ error: { code: "WEBAUTHN_FAILED", message: clientCheck.reason } }, 400);
  }

  const now = nowIso();
  const id = randomUuid();
  const label =
    typeof body.deviceLabel === "string" && body.deviceLabel.trim().length > 0
      ? body.deviceLabel.trim().slice(0, 80)
      : "Passkey";

  await executeStmt(
    c.env.DB,
    `INSERT INTO user_passkeys (id, user_id, credential_id, public_key_spki, sign_count, device_label, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    [id, user.id, body.credentialId, body.publicKeySpki, label, now]
  );

  return c.json({ ok: true, id, deviceLabel: label }, 201);
});

passkeyAuthRoutes.post("/login/options", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { username?: string };
  const kv = getKv(c.env);
  const { challengeId, challenge } = await createPasskeyChallenge(kv, {
    kind: "authentication"
  });

  let allowCredentials: Array<{ type: "public-key"; id: string }> = [];
  if (body?.username && typeof body.username === "string") {
    const u = await queryOne<{ id: string }>(
      c.env.DB,
      `SELECT id FROM users WHERE lower(username) = lower(?) AND deleted_at IS NULL LIMIT 1`,
      [body.username.trim()]
    );
    if (u) {
      const keys = await listPasskeysForUser(c.env.DB, u.id);
      allowCredentials = keys.map((k) => ({ type: "public-key", id: k.credential_id }));
    }
  }

  return c.json({
    challengeId,
    publicKey: {
      challenge,
      rpId: new URL(getExpectedOrigin(c)).hostname,
      allowCredentials,
      userVerification: "preferred",
      timeout: 60000
    }
  });
});

passkeyAuthRoutes.post("/login/verify", async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    challengeId?: string;
    credentialId?: string;
    authenticatorData?: string;
    clientDataJSON?: string;
    signature?: string;
    signCount?: number;
  } | null;

  if (
    !body?.challengeId ||
    !body?.credentialId ||
    !body?.authenticatorData ||
    !body?.clientDataJSON ||
    !body?.signature
  ) {
    return c.json(
      { error: { code: "INVALID_INPUT", message: "Missing passkey assertion fields" } },
      400
    );
  }

  const kv = getKv(c.env);
  const challengeRec = await consumePasskeyChallenge(kv, body.challengeId, "authentication");
  if (!challengeRec) {
    return c.json(
      { error: { code: "INVALID_CHALLENGE", message: "Passkey challenge expired or invalid" } },
      400
    );
  }

  const clientCheck = parseAndValidateClientData({
    clientDataJsonB64Url: body.clientDataJSON,
    expectedType: "webauthn.get",
    expectedChallenge: challengeRec.challenge,
    expectedOrigin: getExpectedOrigin(c)
  });

  if (!clientCheck.ok) {
    return c.json({ error: { code: "WEBAUTHN_FAILED", message: clientCheck.reason } }, 400);
  }

  const passkey = await findPasskeyByCredentialId(c.env.DB, body.credentialId);
  if (!passkey) {
    return c.json({ error: { code: "PASSKEY_NOT_FOUND", message: "Passkey not recognized" } }, 401);
  }

  const validSig = await verifyPasskeyAssertionSignature({
    publicKeySpkiB64Url: passkey.public_key_spki,
    authenticatorDataB64Url: body.authenticatorData,
    clientDataJsonB64Url: body.clientDataJSON,
    signatureB64Url: body.signature
  });

  if (!validSig) {
    return c.json(
      { error: { code: "INVALID_SIGNATURE", message: "Passkey signature check failed" } },
      401
    );
  }

  const nextCount =
    typeof body.signCount === "number" && body.signCount > passkey.sign_count
      ? body.signCount
      : passkey.sign_count + 1;

  await executeStmt(
    c.env.DB,
    `UPDATE user_passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?`,
    [nextCount, nowIso(), passkey.id]
  );

  const userRow = await queryOne<UserLookupRow>(
    c.env.DB,
    `SELECT id, username, display_name, role FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [passkey.user_id]
  );

  if (!userRow) {
    return c.json({ error: { code: "USER_NOT_FOUND", message: "Account not found" } }, 404);
  }

  const ipHash = await hashClientIp(c.req.raw.headers, c.env.IP_HASH_SALT);
  const sess = await createSession(c.env.DB, {
    userId: userRow.id,
    ipHash,
    userAgent: c.req.header("User-Agent") ?? "",
    rememberMe: false
  });

  const secure = isSecureRequest(c.req.url, c.env.ENVIRONMENT);
  const sessionCookieName = getSessionCookieName(c.req.url, c.env.ENVIRONMENT);

  setCookie(c, sessionCookieName, sess.sessionId, {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure,
    maxAge: SESSION_TTL_DEFAULT_SEC
  });

  const fullUser = await queryOne<Parameters<typeof toPublicUser>[0]>(
    c.env.DB,
    `SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [userRow.id]
  );

  return c.json({
    ok: true,
    verified: true,
    user: fullUser
      ? toPublicUser(fullUser)
      : {
          id: userRow.id,
          username: userRow.username,
          display_name: userRow.display_name,
          role: userRow.role
        },
    expires_at: sess.expiresAt
  });
});
