import { ConvexError } from "convex/values";

type ErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "WORKSPACE_LIMIT";

export function appError(message: string, code: ErrorCode = "CONFLICT") {
  return new ConvexError({ code, message });
}
