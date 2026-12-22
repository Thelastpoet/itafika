// ADR 0023: moderator-only actions are gated by a bearer token. MODERATOR_TOKENS is a
// JSON object mapping token -> moderator id, so an approval records a real reviewer in
// change_log rather than an anonymous one.

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim() || null;
}

export function authenticateModerator(env: Env, request: Request): string | null {
  const token = bearerToken(request);
  if (token === null || !env.MODERATOR_TOKENS) return null;

  let map: Record<string, string>;
  try {
    map = JSON.parse(env.MODERATOR_TOKENS) as Record<string, string>;
  } catch {
    // Never log the value: it holds the tokens.
    console.error("MODERATOR_TOKENS is not valid JSON, so nobody can sign in as a moderator");
    return null;
  }
  const moderator = Object.hasOwn(map, token) ? map[token] : null;
  return typeof moderator === "string" && moderator.length > 0 ? moderator : null;
}
