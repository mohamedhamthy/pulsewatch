export function apiError(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

export function apiSuccess<T>(data: T, status = 200, meta?: Record<string, number>) {
  return Response.json(meta ? { data, meta } : { data }, { status });
}

export function apiAuthError(reason: "unauthenticated" | "forbidden") {
  return reason === "unauthenticated"
    ? apiError(401, "UNAUTHENTICATED", "Authentication is required.")
    : apiError(403, "FORBIDDEN", "You do not have permission to perform this action.");
}
