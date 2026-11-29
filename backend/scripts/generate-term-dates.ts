const TERM_LENGTHS_IN_WEEKS = [10, 10, 10, 10, 8] as const;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const WEEKS_PER_YEAR = 52;
const BASE_YEAR = 2026;
const BASE_TERM_ONE_START = new Date(Date.UTC(2026, 0, 12));

type TermDates = {
  term: number;
  start: Date;
  end: Date;
  weeks: number;
};

function termOneStartForYear(year: number): Date {
  const start = new Date(BASE_TERM_ONE_START);
  start.setUTCDate(start.getUTCDate() + (year - BASE_YEAR) * WEEKS_PER_YEAR * 7);
  return start;
}

export function generateTermsForYear(year: number): TermDates[] {
  let start = termOneStartForYear(year);

  return TERM_LENGTHS_IN_WEEKS.map((weeks, index) => {
    const end = new Date(start.getTime() + weeks * 7 * DAY_IN_MILLISECONDS - DAY_IN_MILLISECONDS);
    const term = { term: index + 1, start, end, weeks };
    start = new Date(end.getTime() + DAY_IN_MILLISECONDS);
    return term;
  });
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const year = Number(process.argv[2]);
  if (!Number.isInteger(year) || year < 1900 || year > 9999) {
    console.error("Usage: npm run terms:generate -- <year>");
    process.exitCode = 1;
  } else {
    const terms = generateTermsForYear(year);
    console.log(`Term dates for ${year} (back-to-back teaching weeks):`);
    for (const term of terms) {
      console.log(
        `Term ${term.term}: ${formatDate(term.start)} – ${formatDate(term.end)} (${term.weeks} weeks)`,
      );
    }
    console.log(`Next Term 1 starts: ${formatDate(termOneStartForYear(year + 1))}`);
  }
}
import { pathToFileURL } from "node:url";

