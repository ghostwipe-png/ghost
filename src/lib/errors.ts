import type { ErrorCode } from "../types/api";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown): AppError {
  return new AppError("VALIDATION_ERROR", message, 400, details);
}

export function unauthorized(message = "Authentication required"): AppError {
  return new AppError("UNAUTHORIZED", message, 401);
}

export function forbidden(message = "Insufficient permissions"): AppError {
  return new AppError("FORBIDDEN", message, 403);
}

export function notFound(message = "Resource not found"): AppError {
  return new AppError("NOT_FOUND", message, 404);
}

export function conflict(message = "Resource conflict"): AppError {
  return new AppError("CONFLICT", message, 409);
}

export function rateLimited(message = "Too many requests"): AppError {
  return new AppError("RATE_LIMITED", message, 429);
}
