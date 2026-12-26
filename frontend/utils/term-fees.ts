const STANDARD_TERM_WEEKS = 10;
const TERM_FIVE_WEEKS = 8;

export function getTermWeeks(termNumber: number): number {
  return termNumber === 5 ? TERM_FIVE_WEEKS : STANDARD_TERM_WEEKS;
}

/** Subject prices are the standard ten-week fees. Return the fee in cents. */
export function getTermFeeInCents(standardPrice: number, termNumber: number): number {
  const standardCents = Math.round(standardPrice * 100);
  return Math.round((standardCents * getTermWeeks(termNumber)) / STANDARD_TERM_WEEKS);
}
