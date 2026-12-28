type Offering = { subject_name: string; location: string };

export const CASH_DISCOUNT_CENTS = 2000;

export function isCashDiscountOffering(offering: Offering): boolean {
  return offering.location === "parramatta" &&
    ["biology", "science"].includes(offering.subject_name.trim().toLowerCase());
}

export function isCreditEligible(offering: Offering): boolean {
  return offering.location !== "parramatta" && !(
    offering.location === "cabramatta_and_canley_vale" &&
    offering.subject_name.trim().toLowerCase() === "biology"
  );
}

export function getCashDiscountLabel(offerings: Offering[]): string | null {
  const subjects = new Set(offerings
    .filter((offering) => offering.location === "parramatta")
    .map((offering) => offering.subject_name.trim().toLowerCase()));
  const biology = subjects.has("biology");
  const science = subjects.has("science");
  if (biology && science) return "Cash discount for Parramatta Biology and Parramatta Science";
  if (biology) return "Cash discount for Parramatta Biology";
  if (science) return "Cash discount for Parramatta Science";
  return null;
}
