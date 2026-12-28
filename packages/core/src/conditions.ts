/** One kind of parcel that is taken only if the sender does something first (ADR 0043). */
export interface ParcelCondition {
  package_type: string;
  condition: string;
}

/** Conditions are stored as "fragile:Pack it in a box;liquids:Declare them". Returns null if the text isn't in that form. */
export function parseConditions(text: string): ParcelCondition[] | null {
  const conditions = text.split(";").map((part) => {
    const [, package_type, condition] = /^\s*([a-z][a-z0-9_]*)\s*:\s*(.*\S)\s*$/s.exec(part) ?? [];
    return package_type && condition ? { package_type, condition } : null;
  });
  return conditions.every((item) => item !== null) ? conditions : null;
}

export function formatConditions(conditions: readonly ParcelCondition[]): string {
  return conditions.map(({ package_type, condition }) => `${package_type}:${condition.trim().replaceAll(";", ",")}`).join(";");
}
