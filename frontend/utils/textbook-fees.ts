export const BIOLOGY_TEXTBOOK_FEE_CENTS = 5500;

type TextbookEnrolment = {
  id: string;
  grade: number | null;
  subjectName: string;
  location: string;
};

/** One annual textbook fee per student, assigned to an eligible Term 4 enrolment. */
export function getTextbookFeeEnrolmentId(
  termNumber: number,
  enrolments: TextbookEnrolment[],
): string | undefined {
  if (termNumber !== 4) return undefined;
  return enrolments.filter((item) =>
    item.grade === 12 && item.subjectName.trim().toLowerCase().includes("biology") &&
    ["cabramatta_and_canley_vale", "parramatta"].includes(item.location.toLowerCase()),
  ).map((item) => item.id).sort()[0];
}
