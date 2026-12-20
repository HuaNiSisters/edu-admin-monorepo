import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Location } from "../generated/prisma/client.js";

// Adds demo students to sample-only classes. Existing records are never updated or deleted.
const domain = "@sample.eduadmin.test";
const studentsPerClass = 3;
const maxClassesPerStudent = 3;
const firstNames = ["Alex", "Amelia", "Arjun", "Charlie", "Ella", "Grace", "Harper", "Isaac", "Jasmine", "Kai", "Lena", "Noah", "Olivia", "Priya", "Ruby", "Sam"];
const lastNames = ["Anderson", "Chen", "Davis", "Garcia", "Harris", "Kim", "Lee", "Martin", "Nguyen", "Patel", "Singh", "Taylor", "Wang", "Wilson"];

function stableId(key: string): string {
  const bytes = createHash("sha256").update("eduadmin-attendance-demo:" + key).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function minutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}

function argument(name: string): number {
  const value = process.argv.find((arg) => arg.startsWith("--" + name + "="))?.split("=")[1];
  const number = Number(value);
  if (!value || !Number.isInteger(number) || number < 1) throw new Error("Provide --" + name + "=<number>.");
  return number;
}

type Slot = { day: string; start: number; end: number };
type DemoStudent = { id: string; email: string; grade: number; location: Location; slots: Slot[] };

async function main() {
  const year = argument("year");
  const termNumber = argument("term");
  const apply = process.argv.includes("--apply");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    await prisma.$transaction(async (tx) => {
      if (apply) await tx.$queryRaw`SELECT pg_advisory_xact_lock(742610, 1)::text`;
      const term = await tx.term.findUniqueOrThrow({ where: { year_name: { year, name: termNumber } } });
      const classes = await tx.classTime.findMany({
        where: { active: true, enrolments: { some: { term_id: term.term_id, status: "active" } } },
        orderBy: { class_id: "asc" },
        select: {
          class_id: true, day_of_week: true, start_time: true, end_time: true, capacity: true,
          subject_offering: { select: { grade: true, location: true } },
          enrolments: { where: { term_id: term.term_id }, select: { student_id: true, status: true, student: { select: { email: true } } } },
        },
      });
      const cohorts = new Map<string, DemoStudent[]>();
      const enrolments: { student_id: string; class_id: string; term_id: string; grade_at_enrolment: number }[] = [];
      const attendance: { student_id: string; class_id: string; term_id: string; week: number; status: "present" | "absent" }[] = [];
      const plannedStudents = new Map<string, DemoStudent>();
      const weeks = Math.min(10, Math.max(1, Math.ceil((term.end_date.getTime() - term.start_date.getTime() + 86_400_000) / (7 * 86_400_000))));
      let eligible = 0;
      let skipped = 0;

      for (const classTime of classes) {
        const roster = classTime.enrolments;
        if (roster.some((row) => !row.student.email?.endsWith(domain))) { skipped++; continue; }
        const start = minutes(classTime.start_time);
        const end = minutes(classTime.end_time);
        const baseCount = roster.filter((row) => row.status === "active" && !row.student.email?.startsWith("attendance-demo.")).length;
        if (start === null || end === null || end <= start || (classTime.capacity !== null && baseCount + studentsPerClass > classTime.capacity)) {
          skipped++; continue;
        }
        eligible++;
        const { grade, location } = classTime.subject_offering;
        const cohortKey = [term.term_id, grade, location].join(":");
        const pool = cohorts.get(cohortKey) ?? [];
        cohorts.set(cohortKey, pool);
        const slot = { day: classTime.day_of_week.toLowerCase(), start, end };
        for (let position = 0; position < studentsPerClass; position++) {
          let student = pool.find((candidate) => candidate.slots.length < maxClassesPerStudent &&
            !candidate.slots.some((other) => other.day === slot.day && slot.start < other.end && other.start < slot.end));
          if (!student) {
            const index = pool.length;
            const id = stableId(cohortKey + ":" + index);
            student = { id, email: "attendance-demo." + id + domain, grade, location, slots: [] };
            pool.push(student);
          }
          student.slots.push(slot);
          plannedStudents.set(student.id, student);
          const existing = roster.find((row) => row.student_id === student.id);
          if (existing && existing.status !== "active") continue;
          if (!existing) enrolments.push({ student_id: student.id, class_id: classTime.class_id, term_id: term.term_id, grade_at_enrolment: grade });
          for (let week = 1; week <= weeks; week++) {
            const hash = createHash("sha256").update(student.id + classTime.class_id + week).digest()[0]!;
            // Leave a few weeks unmarked, and show a mixture of present and absent.
            if (hash % 11 === 0) continue;
            attendance.push({ student_id: student.id, class_id: classTime.class_id, term_id: term.term_id, week, status: hash % 7 === 0 ? "absent" : "present" });
          }
        }
      }
      console.log(JSON.stringify({ year, term: termNumber, eligibleClasses: eligible, skippedClasses: skipped, demoStudents: plannedStudents.size, newEnrolments: enrolments.length, attendanceRecordsConsidered: attendance.length, mode: apply ? "apply" : "preview" }));
      if (!apply || !plannedStudents.size) return;

      const students = [...plannedStudents.values()];
      const existing = await tx.student.findMany({ where: { student_id: { in: students.map((student) => student.id) } }, select: { student_id: true, email: true } });
      const expected = new Map(students.map((student) => [student.id, student.email]));
      if (existing.some((student) => expected.get(student.student_id) !== student.email)) throw new Error("A demo ID belongs to another student.");
      await tx.student.createMany({ data: students.map((student) => {
        const hash = createHash("sha256").update(student.id).digest();
        return {
          student_id: student.id, email: student.email, first_name: firstNames[hash[0]! % firstNames.length]!,
          last_name: lastNames[hash[1]! % lastNames.length]!, grade_at_school: student.grade,
          location: student.location, school: "Sample school", suburb_of_home: "Sample suburb",
          student_mobile: "", status: "active" as const, notes: "Sample attendance demo",
        };
      }), skipDuplicates: true });
      await tx.enrolment.createMany({ data: enrolments, skipDuplicates: true });
      await tx.attendance.createMany({ data: attendance, skipDuplicates: true });
    }, { timeout: 120_000, maxWait: 15_000 });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Attendance demo seed failed.");
  process.exitCode = 1;
});
