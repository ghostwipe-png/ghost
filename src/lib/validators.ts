import { z } from "zod";
import { PROJECT_CATEGORIES } from "../config/constants";
import { isAllowedDonationUrl } from "../config/donation-allowlist";

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(30)
  .regex(/^[a-z0-9_-]+$/, "Username must use lowercase letters, numbers, underscores, or hyphens");

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(128);

export const signupSchema = z.object({
  username: usernameSchema,
  email: z.string().trim().email().max(255),
  password: passwordSchema,
  display_name: z.string().trim().min(1).max(100),
  turnstile_token: z.string().optional()
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  remember_me: z.boolean().optional().default(false),
  turnstile_token: z.string().optional()
});

export const resetRequestSchema = z.object({
  email: z.string().trim().email().max(255),
  turnstile_token: z.string().optional()
});

export const resetConfirmSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordSchema
});

export const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(100),
  bio: z.string().max(500).default(""),
  website: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .refine((v) => !v || /^https?:\/\//i.test(v), "Website must start with http:// or https://"),
  location: z.string().trim().max(100).optional().nullable(),
  avatar_url: z.string().trim().max(500).optional().nullable()
});

const optionalDonationSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .refine(
    (v) => !v || isAllowedDonationUrl(v),
    "Donation URL must be an HTTPS link on ko-fi.com, buymeacoffee.com, paypal.me, github.com/sponsors, or patreon.com"
  );

export const createProjectSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  title: z.string().trim().min(1).max(140),
  tagline: z.string().trim().min(1).max(140),
  description: z.string().max(50000).default(""),
  tech_tags: z.array(z.string().trim().min(1).max(30)).max(15).default([]),
  category: z.enum(PROJECT_CATEGORIES).default("general"),
  cover_image_url: z.string().trim().max(500).optional().nullable(),
  gallery_images: z.array(z.string().trim().max(500)).max(6).default([]),
  demo_url: z.string().trim().max(500).optional().nullable(),
  repo_url: z.string().trim().max(500).optional().nullable(),
  visibility: z.enum(["public", "private"]).default("public"),
  status: z.enum(["draft", "published", "archived"]).default("published"),
  donation_url: optionalDonationSchema,
  version: z.string().trim().min(1).max(32).default("0.1.0")
});

export const updateProjectSchema = createProjectSchema.partial().extend({
  changelog: z.string().max(2000).optional()
});

export const createCommentSchema = z.object({
  parent_id: z.string().uuid().optional().nullable(),
  body: z.string().trim().min(1).max(5000),
  turnstile_token: z.string().optional()
});

export const updateCommentSchema = z.object({
  body: z.string().trim().min(1).max(5000)
});

export const upsertReviewSchema = z.object({
  rating_usefulness: z.number().int().min(1).max(5),
  rating_code_quality: z.number().int().min(1).max(5),
  rating_docs: z.number().int().min(1).max(5),
  rating_support: z.number().int().min(1).max(5),
  body: z.string().trim().min(1).max(10000),
  turnstile_token: z.string().optional()
});

export const createReplySchema = z.object({
  body: z.string().trim().min(1).max(5000)
});

export const createReportSchema = z.object({
  target_type: z.enum(["project", "comment", "review", "user"]),
  target_id: z.string().min(1).max(100),
  reason: z.enum(["spam", "harassment", "copyright", "malware", "other"]),
  note: z.string().max(1000).default("")
});

export const resolveReportSchema = z.object({
  status: z.enum(["dismissed", "actioned"]),
  action: z.enum(["none", "soft_delete_target", "suspend_user", "ban_user"]).default("none"),
  suspend_days: z.number().int().min(1).max(365).optional(),
  reason: z.string().trim().min(1).max(500)
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(100),
  scopes: z
    .array(z.enum(["projects:read", "projects:write", "profile:read"]))
    .min(1)
    .default(["projects:read"])
});
