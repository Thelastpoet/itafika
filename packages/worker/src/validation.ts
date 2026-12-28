import { phoneNumber } from "@itafika/core";

import { QUOTE_ID_RE, TRACKING_ID_RE } from "./policy.js";

export const NOTE_MAX_LENGTH = 500;
const SHOP_ORDER_REF_MAX_LENGTH = 120;
const SHOP_HANDOFF_URL_MAX_LENGTH = 1000;

export function clampLimit(raw: string | null): number {
  const n = raw ? Number(raw) : 100;
  if (!Number.isFinite(n)) return 100;
  return Math.min(500, Math.max(1, Math.trunc(n)));
}

/** How many rows to skip. Anything that isn't a whole number from 0 means none. */
export function parseOffset(raw: string | null): number {
  const n = Number(raw ?? 0);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

/** Trims text. Returns null if it is not a string, is blank, or is too long. */
export function parseText(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length === 0 || text.length > maxLength ? null : text;
}

export function parsePhone(value: unknown): string | null {
  const text = parseText(value);
  return text === null ? null : phoneNumber(text);
}

export function parseShopOrderRef(value: unknown): string | null {
  return parseText(value, SHOP_ORDER_REF_MAX_LENGTH);
}

/** Providers open this link from the portal, so only web addresses are allowed. */
export function parseShopHandoffUrl(value: unknown): string | null {
  const text = parseText(value, SHOP_HANDOFF_URL_MAX_LENGTH);
  if (text === null || !URL.canParse(text)) return null;
  const url = new URL(text);
  return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
}

export function isQuoteId(value: unknown): value is string {
  return typeof value === "string" && QUOTE_ID_RE.test(value);
}

export function isTrackingId(value: string): boolean {
  return TRACKING_ID_RE.test(value);
}
