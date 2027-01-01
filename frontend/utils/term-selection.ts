type DatedTerm = { start_date: string; end_date: string };

/** Prefer the active term, then the nearest upcoming term, using Sydney dates. */
export function getCurrentOrNextTerm<T extends DatedTerm>(terms: readonly T[], now = new Date()): T | undefined {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const dated = terms.map((term) => ({ term, start: term.start_date.slice(0, 10), end: term.end_date.slice(0, 10) }))
    .filter(({ start, end }) => /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end);
  const current = dated.filter(({ start, end }) => start <= today && today <= end)
    .sort((a, b) => b.start.localeCompare(a.start))[0];
  return current?.term ?? dated.filter(({ start }) => start > today)
    .sort((a, b) => a.start.localeCompare(b.start))[0]?.term;
}
