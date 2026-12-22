/** Characters people leave out or type differently, such as in Murang'a and Homa Bay. */
export const IGNORED_IN_NAMES = [" ", "'", "’", "-"] as const;

/** A place name as it is compared: "muranga" and "Murang'a" have the same key. */
export function nameKey(name: string): string {
  return IGNORED_IN_NAMES.reduce<string>((key, character) => key.replaceAll(character, ""), name.toLowerCase());
}

/** A package type as it is compared: "Power tools" becomes "power_tools". */
export function packageTypeId(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}
