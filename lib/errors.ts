/** Domain error with a stable code that the UI translates (messages: errors.<code>). */
export class DomainError extends Error {
  constructor(
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "DomainError";
  }
}

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string; fields?: Record<string, string> };

/** Converts thrown errors from services into a serialisable action result. Unknown errors are logged and hidden. */
export function toActionError(e: unknown): { ok: false; error: string } {
  if (e instanceof DomainError) return { ok: false, error: e.code };
  if (e instanceof Error && ["UNAUTHORIZED", "FORBIDDEN", "RATE_LIMITED"].includes(e.message)) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "UNKNOWN" };
}
