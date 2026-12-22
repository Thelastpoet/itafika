import { vi } from "vitest";

const TEAM_DOMAIN = "https://team.example.com";
const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };

const generateKeys = async () => (await crypto.subtle.generateKey(RSA, true, ["sign", "verify"])) as CryptoKeyPair;
const teamKeys = await generateKeys();
export const strangerKeys = await generateKeys();
const publicKey = (await crypto.subtle.exportKey("jwk", teamKeys.publicKey)) as JsonWebKey;

// Stands in for the team's public keys at Cloudflare. No other request may leave the tests.
vi.stubGlobal("fetch", async (input: string) => {
	if (String(input) !== `${TEAM_DOMAIN}/cdn-cgi/access/certs`) throw new Error(`Unexpected request to ${input}`);
	return Response.json({ keys: [{ ...publicKey, kid: "key-1" }] });
});

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const encodeJson = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));

export async function accessToken(claims: Record<string, unknown> = {}, { keys = teamKeys, header = {} } = {}): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	const unsigned = [
		encodeJson({ alg: "RS256", kid: "key-1", ...header }),
		encodeJson({ iss: TEAM_DOMAIN, aud: ["review-app"], email: "reviewer@example.com", iat: now, nbf: now, exp: now + 60, ...claims }),
	].join(".");
	const signature = await crypto.subtle.sign(RSA, keys.privateKey, new TextEncoder().encode(unsigned));
	return `${unsigned}.${encode(new Uint8Array(signature))}`;
}

/** What Cloudflare Access and the reviewer's browser send with a request from the review page. */
export async function reviewer(origin = "https://api.itafika.dev"): Promise<Record<string, string>> {
	return { "cf-access-jwt-assertion": await accessToken(), "content-type": "application/json", origin };
}
