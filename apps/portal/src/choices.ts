export interface Option {
  value: string;
  label: string;
  note?: string;
  /** Stays visible while searching, for choices such as "Someone not listed". */
  always?: boolean;
}

const searchText = (text: string) => text.toLowerCase().replace(/['’]/g, "");

/** Whether the text has every word of the search. "muranga" finds "Murang'a". */
export function matchesSearch(text: string, query: string): boolean {
  const searched = searchText(text);
  return searchText(query).split(/\s+/).every((word) => searched.includes(word));
}

/**
 * What to show from a list that may grow to hundreds. A short list is shown whole. A longer one
 * is searchable, and never shows more than `limit` at once besides the choice already made.
 */
export function visibleOptions(options: readonly Option[], value: string, query: string, limit: number, preview = limit) {
  const listed = options.filter((option) => !option.always);
  const searchable = listed.length > preview;
  const matches = listed.filter((option) => matchesSearch(`${option.label} ${option.note ?? ""}`, query));
  const first = searchable ? matches.slice(0, query.trim() ? limit : preview) : matches;
  const shown = options.filter((option) => option.always || option.value === value || first.includes(option));
  return { searchable, matches, shown, hidden: matches.filter((option) => !shown.includes(option)).length };
}
