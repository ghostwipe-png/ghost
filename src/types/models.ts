export type UserRole = "user" | "moderator" | "admin";
export type ProjectVisibility = "public" | "private";
export type ProjectStatus = "draft" | "published" | "archived";
export type ReportTargetType = "project" | "comment" | "review" | "user";
export type ReportReason = "spam" | "harassment" | "copyright" | "malware" | "other";
export type ReportStatus = "pending" | "dismissed" | "actioned";
export type NotificationType =
  "like" | "comment" | "reply" | "review" | "review_reply" | "follow" | "mention";
export type ApiKeyScope = "projects:read" | "projects:write" | "profile:read";
export type BadgeType = "verified_dev" | "top_reviewer" | "prolific_builder";
export type WebhookEventType =
  | "project.published"
  | "project.updated"
  | "project.released"
  | "review.created"
  | "comment.created"
  | "donation.clicked"
  | "follow.created";

export interface UserRecord {
  id: string;
  username: string;
  email: string;
  email_verified_at: string | null;
  password_hash: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  website: string | null;
  location: string | null;
  role: UserRole;
  reputation: number;
  onboarding_step: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  suspended_until: string | null;
  banned_at: string | null;
}

export interface PublicUser {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  website: string | null;
  location: string | null;
  role: UserRole;
  reputation: number;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  user_id: string;
  ip_hash: string;
  user_agent: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface ProjectRecord {
  id: string;
  owner_user_id: string;
  team_id: string | null;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  tech_tags_json: string;
  category: string;
  cover_image_url: string | null;
  gallery_images_json: string;
  demo_url: string | null;
  repo_url: string | null;
  visibility: ProjectVisibility;
  status: ProjectStatus;
  donation_url: string | null;
  version: string;
  rank_score: number;
  like_count: number;
  comment_count: number;
  review_count: number;
  avg_overall: number;
  avg_usefulness: number;
  avg_code_quality: number;
  avg_docs: number;
  avg_support: number;
  view_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CommentRecord {
  id: string;
  project_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

export interface ReviewRecord {
  id: string;
  project_id: string;
  author_id: string;
  project_version_id: string | null;
  rating_usefulness: number;
  rating_code_quality: number;
  rating_docs: number;
  rating_support: number;
  overall: number;
  body: string;
  helpful_count: number;
  created_at: string;
  updated_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: NotificationType;
  actor_id: string | null;
  target_type: string;
  target_id: string;
  payload_json: string;
  read_at: string | null;
  created_at: string;
}

export interface ReportRecord {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  note: string;
  status: ReportStatus;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface ApiKeyRecord {
  id: string;
  user_id: string;
  name: string;
  key_hash: string;
  scopes_json: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}
