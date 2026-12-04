import { describe, expect, it } from "vitest";
import { moderationLogPageRoutes } from "../src/routes/pages/moderation-log";
import { adminPageRoutes } from "../src/routes/pages/admin";
import { hashPassword, verifyPassword } from "../src/auth/password";
import { passwordSchema } from "../src/lib/validators";

describe("Moderation & Admin Route Redirects", () => {
  it("redirects /moderation-log to /moderation/log", async () => {
    const res = await moderationLogPageRoutes.request("/moderation-log");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/moderation/log");
  });

  it("redirects /admin/moderation to /admin?tab=forums", async () => {
    const res = await adminPageRoutes.request("/admin/moderation");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/admin?tab=forums");
  });
});

describe("Password Hashing & Validation", () => {
  it("hashes and verifies a password accurately", async () => {
    const samplePass = "SamplePass#9920";
    const hash = await hashPassword(samplePass);
    expect(hash).not.toBe(samplePass);
    await expect(verifyPassword(samplePass, hash)).resolves.toBe(true);
    await expect(verifyPassword("WrongPass#0000", hash)).resolves.toBe(false);
  });

  it("enforces password length rules", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("ValidPass#2026").success).toBe(true);
  });
});
