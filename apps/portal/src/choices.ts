export interface Option {
  value: string;
  label: string;
  note?: string;
  /** Stays visible while searching, for choices such as "Someone not listed". */
  always?: boolean;
}

/**
 * What to show from a list that may grow to hundreds. A short list is shown whole. A longer one
 * is searchable, and never shows more than `limit` at once besides the choice already made.
 */
export function visibleOptions(options: readonly Option[], value: string, query: string, limit: number, preview = limit) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const listed = options.filter((option) => !option.always);
  const searchable = listed.length > preview;
  const matches = listed.filter((option) => {
    const text = `${option.label} ${option.note ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const first = searchable ? matches.slice(0, words.length > 0 ? limit : preview) : matches;
  const shown = options.filter((option) => option.always || option.value === value || first.includes(option));
  return { searchable, matches, shown, hidden: matches.filter((option) => !shown.includes(option)).length };
}
