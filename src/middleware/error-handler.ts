import type { ErrorHandler } from "hono";
import { ZodError } from "zod";
import type { Env } from "../env.d";
import { AppError } from "../lib/errors";
import type { ApiErrorBody } from "../types/api";

export const globalErrorHandler: ErrorHandler<{
  Bindings: Env;
  Variables: { requestId: string };
}> = (err, c) => {
  const requestId = c.get("requestId") ?? "unknown";

  if (err instanceof AppError) {
    const body: ApiErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        request_id: requestId,
        ...(err.details !== undefined ? { details: err.details } : {})
      }
    };
    return c.json(body, err.status as 400);
  }

  if (err instanceof ZodError) {
    const body: ApiErrorBody = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request payload",
        request_id: requestId,
        details: err.flatten()
      }
    };
    return c.json(body, 400);
  }

  console.error("Unhandled error", {
    requestId,
    name: err instanceof Error ? err.name : "UnknownError",
    message: err instanceof Error ? err.message : String(err)
  });

  const body: ApiErrorBody = {
    error: {
      code: "INTERNAL",
      message: "An unexpected error occurred",
      request_id: requestId
    }
  };
  return c.json(body, 500);
};
