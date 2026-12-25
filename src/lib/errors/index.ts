import { NextResponse } from "next/server";
import { ZodError } from "zod";
import crypto from "node:crypto";

export type FieldErrors = Record<string, string[]>;

export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors?: FieldErrors;

  constructor(code: string, message: string, status: number, fieldErrors?: FieldErrors) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", fieldErrors?: FieldErrors) {
    super("VALIDATION_ERROR", message, 400, fieldErrors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super("UNAUTHORIZED", message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super("FORBIDDEN", message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super("NOT_FOUND", message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict or stale version") {
    super("CONFLICT", message, 409);
  }
}

export class BusinessRuleError extends AppError {
  constructor(code: string, message: string, fieldErrors?: FieldErrors) {
    super(code, message, 422, fieldErrors);
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests; please try again shortly") {
    super("RATE_LIMITED", message, 429);
  }
}

export function getRequestId(req?: Request): string {
  const existing = req?.headers.get("x-request-id");
  if (existing && /^[a-zA-Z0-9._-]{8,64}$/.test(existing)) {
    return existing;
  }
  return crypto.randomUUID();
}

export function zodFieldErrors(err: ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_root";
    if (!out[key]) out[key] = [];
    out[key]!.push(issue.message);
  }
  return out;
}

export function ok<T>(data: T, init?: { status?: number; headers?: Record<string, string> }) {
  return NextResponse.json(
    { data },
    {
      status: init?.status ?? 200,
      headers: {
        "Cache-Control": "no-store",
        ...(init?.headers ?? {}),
      },
    }
  );
}

export function fail(
  code: string,
  message: string,
  status: number,
  requestId: string,
  fieldErrors?: FieldErrors,
  headers?: Record<string, string>
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(fieldErrors ? { fieldErrors } : {}),
        requestId,
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
        ...(headers ?? {}),
      },
    }
  );
}

export function handleApiError(err: unknown, requestId: string, logFn?: (meta: Record<string, unknown>) => void) {
  if (err instanceof AppError) {
    return fail(err.code, err.message, err.status, requestId, err.fieldErrors);
  }
  if (err instanceof ZodError) {
    return fail("VALIDATION_ERROR", "Invalid request input", 400, requestId, zodFieldErrors(err));
  }

  // Handle PostgreSQL unique/FK violations cleanly without leaking SQL details
  const pgErr = err as { code?: string; cause?: { code?: string } };
  const pgCode = pgErr?.code ?? pgErr?.cause?.code;
  if (pgCode === "23505") {
    return fail("CONFLICT", "A record with this unique value already exists", 409, requestId);
  }
  if (pgCode === "23503") {
    return fail("INVALID_REFERENCE", "Referenced record does not exist in this scope", 422, requestId);
  }
  if (pgCode === "23514") {
    return fail("CONSTRAINT_VIOLATION", "Data violates a domain constraint", 422, requestId);
  }

  if (logFn) {
    logFn({
      requestId,
      errorName: err instanceof Error ? err.name : "UnknownError",
      errorMessage: err instanceof Error ? err.message : String(err),
    });
  }

  return fail("INTERNAL_ERROR", "An unexpected error occurred", 500, requestId);
}
