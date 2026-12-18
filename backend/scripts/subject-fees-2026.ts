export type SubjectName = "Maths" | "English" | "Biology" | "Science" | "OC" | "Selective";

export type SubjectFee = {
  grade: number;
  subject_name: SubjectName;
  price_per_term: number;
  duration_minutes: number;
};

// Fees for a 10-week term and lesson lengths from the 2026 fee schedule.
export const subjectFees2026: readonly SubjectFee[] = [
  ...Array.from({ length: 12 }, (_, index) => {
    const grade = index + 1;
    const price = grade <= 2 ? 200 : grade <= 5 ? 300 : grade <= 10 ? 350 : grade === 11 ? 400 : 450;
    const mathsMinutes = grade <= 2 ? 60 : grade <= 5 ? 90 : 120;
    const englishMinutes = grade <= 2 ? 60 : grade <= 10 ? 90 : 120;
    return [
      { grade, subject_name: "Maths" as const, price_per_term: price, duration_minutes: mathsMinutes },
      { grade, subject_name: "English" as const, price_per_term: price, duration_minutes: englishMinutes },
    ];
  }).flat(),
  ...[6, 7, 8, 9, 10].map((grade) => ({
    grade, subject_name: "Science" as const, price_per_term: 400, duration_minutes: 120,
  })),
  ...[11, 12].map((grade) => ({
    grade, subject_name: "Biology" as const, price_per_term: 550, duration_minutes: 120,
  })),
  { grade: 4, subject_name: "OC", price_per_term: 600, duration_minutes: 180 },
  ...[5, 6].map((grade) => ({
    grade, subject_name: "Selective" as const, price_per_term: 800, duration_minutes: 300,
  })),
];
