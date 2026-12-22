import type { ProviderAccount } from "@itafika/core";

export type { ProviderAccount } from "@itafika/core";

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim() || null;
}

/** Only this hash is stored, never the token itself. */
export async function tokenHash(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function authenticateProvider(db: D1Database, request: Request): Promise<ProviderAccount | null> {
  const token = bearerToken(request);
  if (token === null) return null;

  return await db
    .prepare("SELECT id, provider_id, display_name, status FROM provider_accounts WHERE token_hash = ? AND status = 'active'")
    .bind(await tokenHash(token))
    .first<ProviderAccount>();
}
