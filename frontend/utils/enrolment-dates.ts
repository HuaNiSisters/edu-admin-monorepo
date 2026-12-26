/** Convert a date or database timestamp to the local noon used for enrolments. */
export function toEnrolmentDateValue(value: string): string {
  const date = value.slice(0, 10);
  const parsed = new Date(`${date}T12:00:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== Number(date.slice(0, 4)) ||
    parsed.getMonth() + 1 !== Number(date.slice(5, 7)) ||
    parsed.getDate() !== Number(date.slice(8, 10))
  ) {
    throw new Error("Enter a valid class start date.");
  }
  return parsed.toISOString();
}
