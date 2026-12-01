import { Hono } from "hono";
import type { Env } from "../../../env.d";

const OPENAPI_31_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "Ghost Platform API",
    version: "1.0.0",
    description:
      "Public read-only and authenticated owner/user REST API for Ghost projects, reviews, comments, social actions, and v2 extensions."
  },
  servers: [{ url: "/api/v1", description: "Version 1 API" }],
  paths: {
    "/projects": {
      get: {
        summary: "List public projects",
        parameters: [
          { name: "tag", in: "query", schema: { type: "string" } },
          { name: "category", in: "query", schema: { type: "string" } },
          {
            name: "sort",
            in: "query",
            schema: { type: "string", enum: ["trending", "newest", "top_rated", "most_discussed"] }
          },
          { name: "cursor", in: "query", schema: { type: "string" } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50 } }
        ],
        responses: { "200": { description: "Paginated public projects" } }
      },
      post: {
        summary: "Create a project (session or projects:write API key)",
        responses: {
          "201": { description: "Created project" },
          "401": { description: "Unauthorized" }
        }
      }
    },
    "/projects/{slug}": {
      get: {
        summary: "Get public project by slug",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Project details" },
          "404": { description: "Not found" }
        }
      }
    },
    "/projects/{slug}/reviews": {
      get: {
        summary: "List reviews for a project",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Project reviews" } }
      }
    },
    "/users/{username}": {
      get: {
        summary: "Get public user profile",
        parameters: [{ name: "username", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Public profile" }, "404": { description: "Not found" } }
      }
    },
    "/me/projects": {
      get: {
        summary: "List authenticated user's projects (includes private)",
        responses: {
          "200": { description: "Owner projects" },
          "401": { description: "Unauthorized" }
        }
      }
    }
  }
};

export const openapiRoutes = new Hono<{ Bindings: Env }>();

openapiRoutes.get("/", (c) => {
  c.header("Access-Control-Allow-Origin", "*");
  return c.json(OPENAPI_31_SPEC);
});
