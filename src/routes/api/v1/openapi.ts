import { Hono } from "hono";
import type { Env } from "../../../env.d";

const OPENAPI_31_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "Ghost Platform API",
    version: "1.1.0",
    description:
      "Public read-only and authenticated owner/user REST API for Ghost projects, reviews, comments, social actions, notifications, and webhooks.",
    contact: {
      name: "AdipoTech Support",
      email: "adipotech@gmail.com",
      url: "https://ghost-platform.opinionplus.workers.dev"
    }
  },
  servers: [
    {
      url: "/api/v1",
      description: "Version 1 API"
    }
  ],
  tags: [
    { name: "System", description: "Health, readiness, and edge telemetry" },
    { name: "Projects", description: "Public and owner project registry operations" },
    { name: "Engagement", description: "Reviews, comments, likes, bookmarks, and follows" },
    { name: "Users", description: "Public profiles and authenticated user resources" },
    { name: "Webhooks", description: "Event subscriptions and signed delivery endpoints" }
  ],
  components: {
    securitySchemes: {
      BearerApiKey: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "ghst_live_...",
        description: "Scoped Ghost API key passed in Authorization: Bearer <token>"
      },
      SessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "__Host-ghost_session",
        description: "Authenticated browser session cookie (requires x-csrf-token on mutations)"
      }
    },
    schemas: {
      ErrorResponse: {
        type: "object",
        required: ["error"],
        properties: {
          error: {
            type: "object",
            required: ["code", "message"],
            properties: {
              code: { type: "string", example: "UNAUTHORIZED" },
              message: { type: "string", example: "Authentication required" },
              requestId: { type: "string", example: "req_01J..." }
            }
          }
        }
      },
      Project: {
        type: "object",
        required: ["id", "slug", "title", "tagline", "status", "visibility", "created_at"],
        properties: {
          id: { type: "string", example: "prj_01J..." },
          slug: { type: "string", example: "ghost-sms" },
          title: { type: "string", example: "Ghost SMS" },
          tagline: {
            type: "string",
            example: "Open-source Material 3 Android SMS & M-Pesa ledger client"
          },
          description: { type: "string" },
          category: { type: "string", example: "android" },
          tags: {
            type: "array",
            items: { type: "string" },
            example: ["kotlin", "material3", "android"]
          },
          repo_url: { type: "string", format: "uri", nullable: true },
          demo_url: { type: "string", format: "uri", nullable: true },
          visibility: { type: "string", enum: ["public", "unlisted", "private"] },
          status: { type: "string", enum: ["draft", "published", "archived"] },
          likes_count: { type: "integer", minimum: 0 },
          reviews_count: { type: "integer", minimum: 0 },
          avg_rating: { type: "number", minimum: 0, maximum: 5 },
          created_at: { type: "string", format: "date-time" },
          updated_at: { type: "string", format: "date-time" }
        }
      },
      ProjectCreateInput: {
        type: "object",
        required: ["title", "tagline"],
        properties: {
          title: { type: "string", minLength: 2, maxLength: 100 },
          slug: { type: "string", pattern: "^[a-z0-9-]+$", maxLength: 80 },
          tagline: { type: "string", minLength: 4, maxLength: 180 },
          description: { type: "string", maxLength: 10000 },
          category: { type: "string", maxLength: 40 },
          tags: {
            type: "array",
            maxItems: 10,
            items: { type: "string", maxLength: 32 }
          },
          repo_url: { type: "string", format: "uri" },
          demo_url: { type: "string", format: "uri" },
          visibility: {
            type: "string",
            enum: ["public", "unlisted", "private"],
            default: "public"
          }
        }
      },
      PaginatedProjects: {
        type: "object",
        required: ["items", "nextCursor"],
        properties: {
          items: {
            type: "array",
            items: { $ref: "#/components/schemas/Project" }
          },
          nextCursor: { type: "string", nullable: true }
        }
      },
      Review: {
        type: "object",
        required: ["id", "project_id", "user_id", "rating", "body", "created_at"],
        properties: {
          id: { type: "string" },
          project_id: { type: "string" },
          user_id: { type: "string" },
          rating: { type: "integer", minimum: 1, maximum: 5 },
          title: { type: "string", nullable: true },
          body: { type: "string" },
          created_at: { type: "string", format: "date-time" }
        }
      },
      Comment: {
        type: "object",
        required: ["id", "project_id", "user_id", "body", "created_at"],
        properties: {
          id: { type: "string" },
          project_id: { type: "string" },
          parent_id: { type: "string", nullable: true },
          user_id: { type: "string" },
          body: { type: "string" },
          created_at: { type: "string", format: "date-time" }
        }
      },
      UserProfile: {
        type: "object",
        required: ["id", "username", "display_name", "reputation", "created_at"],
        properties: {
          id: { type: "string" },
          username: { type: "string", example: "ghostwipe" },
          display_name: { type: "string", example: "Peterson Adipo" },
          bio: { type: "string", nullable: true },
          website_url: { type: "string", format: "uri", nullable: true },
          github_username: { type: "string", nullable: true },
          reputation: { type: "integer" },
          followers_count: { type: "integer", minimum: 0 },
          following_count: { type: "integer", minimum: 0 },
          created_at: { type: "string", format: "date-time" }
        }
      }
    }
  },
  paths: {
    "/healthz": {
      get: {
        tags: ["System"],
        summary: "Liveness and readiness probe",
        responses: {
          "200": {
            description: "Service healthy",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean", example: true },
                    timestamp: { type: "string", format: "date-time" }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/status": {
      get: {
        tags: ["System"],
        summary: "Detailed edge component health summary",
        responses: {
          "200": { description: "Component status payload" }
        }
      }
    },
    "/projects": {
      get: {
        tags: ["Projects"],
        summary: "List public projects",
        parameters: [
          { name: "tag", in: "query", schema: { type: "string" } },
          { name: "category", in: "query", schema: { type: "string" } },
          {
            name: "sort",
            in: "query",
            schema: {
              type: "string",
              enum: ["trending", "newest", "top_rated", "most_discussed"],
              default: "trending"
            }
          },
          { name: "cursor", in: "query", schema: { type: "string" } },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 50, default: 20 }
          }
        ],
        responses: {
          "200": {
            description: "Paginated public projects",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/PaginatedProjects" }
              }
            }
          }
        }
      },
      post: {
        tags: ["Projects"],
        summary: "Create a project (session or projects:write API key)",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProjectCreateInput" }
            }
          }
        },
        responses: {
          "201": {
            description: "Created project",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Project" }
              }
            }
          },
          "400": {
            description: "Validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/projects/{slug}": {
      get: {
        tags: ["Projects"],
        summary: "Get public project by slug",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Project details",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Project" }
              }
            }
          },
          "404": {
            description: "Project not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/projects/{slug}/reviews": {
      get: {
        tags: ["Engagement"],
        summary: "List reviews for a project",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Project reviews",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    items: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Review" }
                    }
                  }
                }
              }
            }
          },
          "404": {
            description: "Project not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/projects/{slug}/comments": {
      get: {
        tags: ["Engagement"],
        summary: "List threaded comments for a project",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Project comments",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    items: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Comment" }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/projects/{slug}/like": {
      post: {
        tags: ["Engagement"],
        summary: "Toggle like on a project",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Updated like state" },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/projects/{slug}/bookmark": {
      post: {
        tags: ["Engagement"],
        summary: "Toggle bookmark on a project",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Updated bookmark state" },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/users/{username}": {
      get: {
        tags: ["Users"],
        summary: "Get public user profile",
        parameters: [{ name: "username", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Public profile",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UserProfile" }
              }
            }
          },
          "404": {
            description: "User not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/me": {
      get: {
        tags: ["Users"],
        summary: "Get authenticated user account details",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        responses: {
          "200": {
            description: "Authenticated user profile",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UserProfile" }
              }
            }
          },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/me/projects": {
      get: {
        tags: ["Projects", "Users"],
        summary: "List authenticated user's projects (includes private and unlisted)",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        responses: {
          "200": {
            description: "Owner projects",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/PaginatedProjects" }
              }
            }
          },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/notifications": {
      get: {
        tags: ["Users"],
        summary: "List notifications for authenticated user",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        responses: {
          "200": { description: "User notification feed" },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    },
    "/webhooks": {
      get: {
        tags: ["Webhooks"],
        summary: "List configured outbound webhook endpoints",
        security: [{ BearerApiKey: [] }, { SessionCookie: [] }],
        responses: {
          "200": { description: "Configured webhooks" },
          "401": {
            description: "Unauthorized",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" }
              }
            }
          }
        }
      }
    }
  }
} as const;

export const openapiRoutes = new Hono<{ Bindings: Env }>();

openapiRoutes.get("/", (c) => {
  return c.json(OPENAPI_31_SPEC, 200, {
    "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff"
  });
});
