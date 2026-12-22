// ADR 0029: Cloudflare Access signs the reviewer in and adds a signed token to every request
// it lets through. The Worker checks that token itself, so the review page stays closed if
// the Access rule is missing, or if a request arrives by another route.

const KEY_LIFETIME_MS = 60 * 60 * 1000;
/** An unknown key id may be a new key, but must not let a stranger make us fetch on every request. */
const REFETCH_AFTER_MS = 60 * 1000;
const CLOCK_SKEW_SECONDS = 60;
const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };

interface SigningKeys {
  teamDomain: string;
  fetchedAt: number;
  keys: Map<string, CryptoKey>;
}

let cached: SigningKeys | null = null;

async function fetchSigningKeys(teamDomain: string): Promise<SigningKeys> {
  const response = await fetch(`${teamDomain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error(`Cloudflare Access keys returned ${response.status}`);
  const { keys } = (await response.json()) as { keys: Array<JsonWebKey & { kid: string }> };
  const imported = await Promise.all(
    keys.map(async (key) => [key.kid, await crypto.subtle.importKey("jwk", key, RSA, false, ["verify"])] as const),
  );
  return { teamDomain, fetchedAt: Date.now(), keys: new Map(imported) };
}

async function signingKey(teamDomain: string, keyId: string): Promise<CryptoKey | undefined> {
  const age = cached?.teamDomain === teamDomain ? Date.now() - cached.fetchedAt : Infinity;
  if (age > KEY_LIFETIME_MS || (age > REFETCH_AFTER_MS && !cached?.keys.has(keyId))) {
    cached = await fetchSigningKeys(teamDomain);
  }
  return cached?.keys.get(keyId);
}

function decode(part: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
}

const decodeJson = (part: string) => JSON.parse(new TextDecoder().decode(decode(part))) as Record<string, unknown>;

async function verifiedEmail(token: string, teamDomain: string, audience: string): Promise<string | null> {
  const [header, claims, signature, extra] = token.split(".");
  if (!header || !claims || !signature || extra !== undefined) return null;

  const { alg, kid } = decodeJson(header);
  if (alg !== "RS256" || typeof kid !== "string") return null;
  const key = await signingKey(teamDomain, kid);
  if (!key) return null;
  const signed = new TextEncoder().encode(`${header}.${claims}`);
  if (!(await crypto.subtle.verify(RSA, key, decode(signature), signed))) return null;

  const { aud, iss, exp, nbf, email } = decodeJson(claims);
  const now = Date.now() / 1000;
  if (iss !== teamDomain) return null;
  if (!(Array.isArray(aud) ? aud : [aud]).includes(audience)) return null;
  if (typeof exp !== "number" || exp <= now) return null;
  if (typeof nbf === "number" && nbf > now + CLOCK_SKEW_SECONDS) return null;
  // A service token has no email; only a person can review.
  return typeof email === "string" && email ? email : null;
}

/** The email of the reviewer Cloudflare Access signed in, or null. Without its settings, nobody gets in. */
export async function reviewerEmail(request: Request, env: Env): Promise<string | null> {
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return null;
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
    console.error("ACCESS_TEAM_DOMAIN or ACCESS_AUD is not set, so nobody can open the review page");
    return null;
  }
  try {
    return await verifiedEmail(token, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
  } catch (error) {
    // A malformed token, or the keys could not be fetched. Never log the token.
    console.error("Could not check the Cloudflare Access token:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}
