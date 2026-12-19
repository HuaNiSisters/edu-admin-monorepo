type DatedTerm = {
  start_date: string;
  end_date: string;
};

const sydneyDateFormatter = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function sydneyDateKey(date: Date): string {
  const parts = sydneyDateFormatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return [value("year"), value("month"), value("day")].join("-");
}

/** Select the current term, the latest completed term during a break, or the first upcoming term. */
export function getDefaultAttendanceTerm<T extends DatedTerm>(
  terms: readonly T[],
  now: Date = new Date(),
): T | undefined {
  const today = sydneyDateKey(now);
  const datedTerms = terms
    .map((term) => ({ term, start: term.start_date.slice(0, 10), end: term.end_date.slice(0, 10) }))
    .filter(({ start, end }) => /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end);

  const current = datedTerms
    .filter(({ start, end }) => start <= today && today <= end)
    .sort((a, b) => b.start.localeCompare(a.start))[0];
  if (current) return current.term;

  const previous = datedTerms
    .filter(({ end }) => end < today)
    .sort((a, b) => b.end.localeCompare(a.end) || b.start.localeCompare(a.start))[0];
  if (previous) return previous.term;

  return datedTerms.sort((a, b) => a.start.localeCompare(b.start))[0]?.term;
}
