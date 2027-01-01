type Offering = { subject_name: string; location: string };

export const CASH_DISCOUNT_CENTS = 2000;

export type CashDiscountSubject = "biology" | "science";

export function getCashDiscountSubject(offering: Offering): CashDiscountSubject | null {
  if (offering.location !== "parramatta") return null;
  const subject = offering.subject_name.trim().toLowerCase();
  return subject === "biology" || subject === "science" ? subject : null;
}

export function getCashDiscountSubjectLabel(subject: CashDiscountSubject): string {
  return `Cash discount for Parramatta ${subject === "biology" ? "Biology" : "Science"}`;
}

export function getCashDiscountEnrolments<T extends { ClassTime: { SubjectOffering: Offering } }>(enrolments: T[]): T[] {
  return enrolments.filter((item) => getCashDiscountSubject(item.ClassTime.SubjectOffering) !== null);
}

export function isCreditEligible(offering: Offering): boolean {
  return offering.location !== "parramatta" && !(
    offering.location === "cabramatta_and_canley_vale" &&
    offering.subject_name.trim().toLowerCase() === "biology"
  );
}
