import type { ProjectStatus, ProjectVisibility, UserRole } from "./models";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "TURNSTILE_FAILED"
  | "UPSTREAM_ERROR"
  | "INTERNAL";

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    request_id: string;
    details?: unknown;
  };
}

export interface PublicProjectDto {
  id: string;
  slug: string;
  owner_username: string;
  title: string;
  tagline: string;
  description_markdown: string;
  tech_tags: string[];
  category: string;
  cover_image_url: string | null;
  gallery_images: string[];
  demo_url: string | null;
  repo_url: string | null;
  visibility: ProjectVisibility;
  status: ProjectStatus;
  donation_url: string | null;
  version: string;
  metrics: {
    likes: number;
    comments: number;
    reviews: number;
    views: number;
    rank_score: number;
  };
  ratings: {
    overall: number;
    usefulness: number;
    code_quality: number;
    docs: number;
    support: number;
  };
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicProfileDto {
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
  stats: {
    public_projects: number;
    followers: number;
    following: number;
  };
}

export interface CursorPage<T> {
  items: T[];
  next_cursor: string | null;
}
