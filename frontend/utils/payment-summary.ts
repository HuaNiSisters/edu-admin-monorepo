type OwingSummaryRow = {
  enrolment_id: string;
  amount_outstanding: number;
  student_name: string;
  student_mobile: string;
  parents: { name: string; phone: string }[];
  term_label: string;
  subject_name: string;
  grade: number;
  location: string;
  day_of_week: string;
};

type SummaryFilter = { id: string; value: unknown };

/** Sum each outstanding enrolment once, respecting the payments page filters. */
export function getFilteredOwings(
  owings: OwingSummaryRow[],
  filters: SummaryFilter[],
  search: string,
  matchingPaymentEnrolmentIds: Set<string>,
): OwingSummaryRow[] {
  const query = search.trim().toLowerCase();
  const paymentOnlyFilters = filters.filter((filter) =>
    ["payment_type", "status"].includes(filter.id) && Array.isArray(filter.value) && filter.value.length > 0,
  );
  const seen = new Set<string>();
  const matching: OwingSummaryRow[] = [];
  for (const owing of owings) {
    if (seen.has(owing.enrolment_id)) continue;
    const matchesDimensions = filters.every(({ id, value }) => {
      if (!Array.isArray(value) || !value.length || ["payment_type", "status"].includes(id)) return true;
      return value.includes(String(owing[id as keyof OwingSummaryRow] ?? ""));
    });
    if (!matchesDimensions) continue;
    const hasMatchingPayment = matchingPaymentEnrolmentIds.has(owing.enrolment_id);
    if (paymentOnlyFilters.length && !hasMatchingPayment) continue;
    const searchable = [owing.student_name, owing.student_mobile, owing.term_label, owing.subject_name,
      ...owing.parents.flatMap((parent) => [parent.name, parent.phone])].join(" ").toLowerCase();
    if (query && !hasMatchingPayment && !searchable.includes(query)) continue;
    seen.add(owing.enrolment_id);
    matching.push(owing);
  }
  return matching;
}

export function getFilteredOwingCents(
  owings: OwingSummaryRow[], filters: SummaryFilter[], search: string, matchingPaymentEnrolmentIds: Set<string>,
): number {
  return getFilteredOwings(owings, filters, search, matchingPaymentEnrolmentIds)
    .reduce((total, owing) => total + Math.round(owing.amount_outstanding * 100), 0);
}

export function getOwingPaymentCount(
  owings: { enrolment_id: string }[], payments: { enrolment_id: string }[],
): number {
  const owingIds = new Set(owings.map((owing) => owing.enrolment_id));
  return payments.filter((payment) => owingIds.has(payment.enrolment_id)).length;
}
