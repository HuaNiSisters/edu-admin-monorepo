type NamedStudent = {
  studentId: string;
  firstName: string;
  lastName: string;
};

const nameCollator = new Intl.Collator("en-AU", { sensitivity: "base" });

export function compareAttendanceStudents(a: NamedStudent, b: NamedStudent): number {
  return nameCollator.compare(a.firstName, b.firstName)
    || nameCollator.compare(a.lastName, b.lastName)
    || a.studentId.localeCompare(b.studentId);
}
