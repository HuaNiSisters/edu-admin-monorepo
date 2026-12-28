type PaymentTerm = { term_id: string; start_date: string; end_date: string };
type PaymentEnrolment = { class_id: string; term_id: string };

export function canEnrolForPayment(term: PaymentTerm, today: string): boolean {
  return term.end_date.slice(0, 10) >= today;
}

/** Include every enrolled term, plus current and future terms. */
export function getPaymentTerms<T extends PaymentTerm>(
  terms: T[],
  currentTerm: T,
  enrolments: PaymentEnrolment[],
  today: string,
): T[] {
  const enrolledTermIds = new Set(enrolments.map((item) => item.term_id));
  return [...new Map(
    [currentTerm, ...terms]
      .filter((term) =>
        term.term_id === currentTerm.term_id ||
        enrolledTermIds.has(term.term_id) ||
        canEnrolForPayment(term, today),
      )
      .map((term) => [term.term_id, term] as const),
  ).values()].sort((a, b) => a.start_date.localeCompare(b.start_date));
}

/** Past terms use their own enrolments. Open terms can also use the source classes. */
export function getPaymentEnrolmentOptions<T extends PaymentEnrolment>(
  source: T[],
  studentEnrolments: T[],
  term: PaymentTerm,
  today: string,
): T[] {
  const options = new Map<string, T>();
  for (const item of studentEnrolments) {
    if (item.term_id === term.term_id) options.set(item.class_id, item);
  }
  if (canEnrolForPayment(term, today)) {
    for (const item of source) {
      if (!options.has(item.class_id)) options.set(item.class_id, item);
    }
  }
  return [...options.values()];
}
