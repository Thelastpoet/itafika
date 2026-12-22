const WEBSITE = "It's on their website";

/** How people know a price. */
export const PRICE_SOURCES = ["I paid this price", "I work there", "I called them", "I saw it at their office", WEBSITE];

/** How people know a place, transporter or transport type. */
export const GENERAL_SOURCES = ["I've used it or been there", "I work there", "I called them", WEBSITE];

/** What to ask after an answer: the web page, or the month for anything that goes out of date. */
export function sourceFollowUp(choice: string): "link" | "month" | null {
  if (choice === WEBSITE) return "link";
  return choice === "" || choice === "I work there" ? null : "month";
}

/** One sentence for reviewers, for example "I called them, December 2026". */
export function joinSource(choice: string, detail: string): string {
  if (!choice || !detail.trim()) return choice;
  return `${choice}${sourceFollowUp(choice) === "link" ? ": " : ", "}${detail.trim()}`;
}

/** The reverse of joinSource. Text that starts with none of the choices is the person's own words. */
export function splitSource(value: string, choices: readonly string[]): { choice: string; detail: string } {
  const choice = choices.find((option) => value === option || value.startsWith(`${option}, `) || value.startsWith(`${option}: `));
  return choice ? { choice, detail: value.slice(choice.length + 2) } : { choice: "", detail: value };
}

/** This month and the two before it, then "Earlier". */
export function monthOptions(today: Date): Array<{ value: string; label: string }> {
  const months = [0, 1, 2].map((back) =>
    new Date(today.getFullYear(), today.getMonth() - back, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
  );
  return [...months.map((month) => ({ value: month, label: month })), { value: `before ${months[2]}`, label: "Earlier" }];
}
