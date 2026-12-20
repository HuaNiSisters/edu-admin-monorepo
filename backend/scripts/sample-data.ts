import { createHash } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";
import { subjectFees2026 } from "./subject-fees-2026.js";

const SAMPLE_DOMAIN = "sample.eduadmin.test";
const YEAR = 2026;
const STUDENT_COUNT = 100;
const PARENT_COUNT = 120;
const TUTOR_COUNT = 10;

const firstNames = [
  "Aarav", "Amelia", "Arjun", "Charlotte", "Chloe", "Daniel", "Ella", "Ethan",
  "Grace", "Hamish", "Isla", "Jack", "Jasmine", "Kai", "Lachlan", "Layla",
  "Leo", "Liam", "Lucas", "Mia", "Noah", "Olivia", "Priya", "Ruby", "Sienna",
];
const lastNames = [
  "Anderson", "Brown", "Chen", "Davis", "Edwards", "Garcia", "Harris", "Jones",
  "Khan", "Lee", "Martin", "Nguyen", "O'Brien", "Patel", "Roberts", "Singh",
  "Smith", "Taylor", "Wang", "Wilson",
];
const locations = ["cabramatta_and_canley_vale", "parramatta", "online"] as const;
type SampleLocation = (typeof locations)[number];

// Stable UUIDs identify only records created by this seed, including offerings
// whose names also occur in the real fee schedule.
function sampleId(key: string): string {
  const bytes = createHash("sha1")
    .update(Buffer.from("a1f67578a9a34d94b7b59ce0f46e6db5", "hex"))
    .update(key)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function email(kind: string, index: number): string {
  return `${kind}.${String(index + 1).padStart(3, "0")}@${SAMPLE_DOMAIN}`;
}

function offeringKey(subject: string, grade: number, location: SampleLocation): string {
  return `${subject}|${grade}|${location}`;
}

function dateAfter(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function termRows() {
  let start = new Date("2026-01-12T00:00:00.000Z");
  return [10, 10, 10, 10, 8].map((weeks, index) => {
    const row = { year: YEAR, name: index + 1, start_date: start, end_date: dateAfter(start, weeks * 7 - 1) };
    start = dateAfter(start, weeks * 7);
    return row;
  });
}

function buildClassPlans() {
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  type Interval = { day: string; start: number; end: number };
  const occupiedGrades = new Map<string, Interval[]>();
  const occupiedTutors = new Map<string, Interval[]>();
  const plans = [];
  const orderedFees = [...subjectFees2026].sort((a, b) => b.duration_minutes - a.duration_minutes);
  const time = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const available = (bookings: Map<string, Interval[]>, key: string, slot: Interval) =>
    !(bookings.get(key) ?? []).some((other) =>
      other.day === slot.day && slot.start < other.end && other.start < slot.end);
  const book = (bookings: Map<string, Interval[]>, key: string, slot: Interval) =>
    bookings.set(key, [...(bookings.get(key) ?? []), slot]);

  for (const [locationIndex, location] of locations.entries()) {
    // Tutors stay at one location and cannot teach two classes at once.
    const tutorIndexes = locationIndex === 0 ? [0, 1, 2, 3] : locationIndex === 1 ? [4, 5, 6] : [7, 8, 9];
    for (const [feeIndex, fee] of orderedFees.entries()) {
      const key = offeringKey(fee.subject_name, fee.grade, location);
      // Run the longer OC and Selective sessions on Saturdays.
      const starts = fee.subject_name === "Selective" ? [540, 840]
        : fee.subject_name === "OC" ? [540, 735, 930]
        : undefined;
      const slots = starts
        ? starts.map((start) => ({ day: "Saturday", start }))
        : [
          ...weekdays.map((day) => ({ day, start: 960 })),
          ...weekdays.map((day) => ({ day, start: 1095 })),
          ...[540, 675, 810, 945].map((start) => ({ day: "Saturday", start })),
        ];
      let assigned = false;
      for (const start of slots) {
        const slot = { ...start, end: start.start + fee.duration_minutes };
        const gradeKey = `${location}|${fee.grade}`;
        if (!available(occupiedGrades, gradeKey, slot)) continue;
        for (let offset = 0; offset < tutorIndexes.length; offset += 1) {
          const tutorIndex = tutorIndexes[(feeIndex + offset) % tutorIndexes.length]!;
          const tutorKey = String(tutorIndex);
          if (!available(occupiedTutors, tutorKey, slot)) continue;
          book(occupiedGrades, gradeKey, slot);
          book(occupiedTutors, tutorKey, slot);
          plans.push({
            key, fee, location,
            class_id: sampleId(`class:${key}`),
            tutor_id: sampleId(`tutor:${tutorIndex}`),
            day_of_week: slot.day, start_time: time(slot.start), end_time: time(slot.end),
          });
          assigned = true;
          break;
        }
        if (assigned) break;
      }
      if (!assigned) throw new Error(`No sample timetable slot available for ${key}.`);
    }
  }
  return plans;
}

const classPlans = buildClassPlans();

// Recognise the previous script's offerings only when its sample tutor and
// original class schedule agree. This avoids claiming unrelated offerings.
const legacyClasses = [
  [7, "Primary", "Monday", "16:00", "17:30"], [7, "Selective", "Tuesday", "16:00", "17:30"],
  [7, "OC", "Wednesday", "16:00", "17:30"], [7, "Mathematics", "Saturday", "09:00", "10:30"],
  [8, "English", "Monday", "17:45", "19:15"], [8, "Science", "Tuesday", "17:45", "19:15"],
  [8, "Biology", "Wednesday", "17:45", "19:15"], [8, "Chemistry", "Saturday", "10:45", "12:15"],
  [9, "Physics", "Thursday", "16:00", "17:30"], [9, "Economics", "Friday", "16:00", "17:30"],
  [9, "Mathematics", "Thursday", "17:45", "19:15"], [9, "English", "Saturday", "13:00", "14:30"],
  [10, "Science", "Monday", "16:00", "17:30"], [10, "Selective", "Tuesday", "16:00", "17:30"],
  [10, "Mathematics", "Wednesday", "16:00", "17:30"], [10, "English", "Saturday", "14:45", "16:15"],
  [11, "Physics", "Monday", "17:45", "19:15"], [11, "Economics", "Tuesday", "17:45", "19:15"],
  [12, "Mathematics", "Thursday", "16:00", "17:30"], [12, "English", "Friday", "16:00", "17:30"],
] as const;
const legacyClassKeys = new Set(legacyClasses.map((row) => JSON.stringify(row)));

async function cleanSampleData(tx: Prisma.TransactionClient) {
  const students = await tx.student.findMany({
    where: { email: { endsWith: `@${SAMPLE_DOMAIN}` } },
    select: { student_id: true },
  });
  const tutors = await tx.tutor.findMany({
    where: { email: { endsWith: `@${SAMPLE_DOMAIN}` } },
    select: { tutor_id: true },
  });
  const studentIds = students.map((student) => student.student_id);
  const tutorIds = tutors.map((tutor) => tutor.tutor_id);
  const tutorIdSet = new Set(tutorIds);
  const seededOfferingIds = classPlans.map((plan) => sampleId(`offering:${plan.key}`));
  const seededClassIds = new Set(classPlans.map((plan) => plan.class_id));
  const offerings = await tx.subjectOffering.findMany({
    where: {
      OR: [
        { subject_id: { in: seededOfferingIds } },
        { tutorTutor_id: { in: tutorIds } },
        { subject_name: { startsWith: "Sample " } },
      ],
    },
    select: {
      subject_id: true, subject_name: true, grade: true, tutorTutor_id: true,
      classTimes: { select: { class_id: true, tutor_id: true, day_of_week: true, start_time: true, end_time: true } },
    },
  });
  const classIds = new Set(seededClassIds);
  const offeringIds: string[] = [];
  const seededOfferingSet = new Set(seededOfferingIds);
  for (const offering of offerings) {
    if (seededOfferingSet.has(offering.subject_id)) {
      offeringIds.push(offering.subject_id);
      continue;
    }
    const prefixed = offering.subject_name.startsWith("Sample ");
    const legacyMatches = offering.classTimes.filter((classTime) => {
      const key = JSON.stringify([
        offering.grade, offering.subject_name, classTime.day_of_week, classTime.start_time, classTime.end_time,
      ]);
      return (prefixed && (classTime.tutor_id === null || tutorIdSet.has(classTime.tutor_id))) ||
        (classTime.tutor_id !== null && classTime.tutor_id === offering.tutorTutor_id &&
          tutorIdSet.has(classTime.tutor_id) && legacyClassKeys.has(key));
    });
    if (prefixed || legacyMatches.length) {
      offeringIds.push(offering.subject_id);
      for (const classTime of legacyMatches) classIds.add(classTime.class_id);
    }
  }

  const selectedClassIds = [...classIds];
  // Never cascade through a sample class that has since been used by a real student.
  const [otherEnrolments, otherAttendances, otherTutorClasses] = await Promise.all([
    tx.enrolment.count({ where: { class_id: { in: selectedClassIds }, student_id: { notIn: studentIds } } }),
    tx.attendance.count({ where: { class_id: { in: selectedClassIds }, student_id: { notIn: studentIds } } }),
    tx.classTime.count({ where: { tutor_id: { in: tutorIds }, class_id: { notIn: selectedClassIds } } }),
  ]);
  const externalClasses = await tx.classTime.findMany({
    where: { offering_id: { in: offeringIds }, class_id: { notIn: selectedClassIds } },
    select: { offering_id: true },
  });
  const sharedOfferingIds = new Set(externalClasses.map((classTime) => classTime.offering_id));
  const removableOfferingIds = offeringIds.filter((id) => !sharedOfferingIds.has(id));
  const otherTutorOfferings = await tx.subjectOffering.count({
    where: { tutorTutor_id: { in: tutorIds }, subject_id: { notIn: removableOfferingIds } },
  });
  if (otherEnrolments || otherAttendances || otherTutorClasses || otherTutorOfferings) {
    throw new Error("Sample records are referenced by other classes or students. Resolve those references before cleaning.");
  }

  const enrolments = await tx.enrolment.findMany({
    where: { student_id: { in: studentIds } },
    select: { enrolment_id: true },
  });
  const enrolmentIds = enrolments.map((enrolment) => enrolment.enrolment_id);
  await tx.smsSendAttempt.deleteMany({ where: { enrolment_id: { in: enrolmentIds } } });
  await tx.payment.deleteMany({ where: { enrolment_id: { in: enrolmentIds } } });
  await tx.attendance.deleteMany({ where: { student_id: { in: studentIds } } });
  await tx.enrolment.deleteMany({ where: { enrolment_id: { in: enrolmentIds } } });
  await tx.studentParent.deleteMany({ where: { student_id: { in: studentIds } } });
  await tx.student.deleteMany({ where: { student_id: { in: studentIds } } });
  await tx.classTime.deleteMany({ where: { class_id: { in: selectedClassIds } } });
  await tx.subjectOffering.deleteMany({ where: { subject_id: { in: removableOfferingIds } } });
  await tx.tutor.deleteMany({ where: { tutor_id: { in: tutorIds } } });
  await tx.parent.deleteMany({
    where: { email: { endsWith: `@${SAMPLE_DOMAIN}` }, children: { none: {} } },
  });
}

async function seedSampleData(tx: Prisma.TransactionClient) {
  await tx.term.createMany({ data: termRows(), skipDuplicates: true });
  const term = await tx.term.findUniqueOrThrow({ where: { year_name: { year: YEAR, name: 4 } } });

  await tx.tutor.createMany({
    data: Array.from({ length: TUTOR_COUNT }, (_, index) => ({
      tutor_id: sampleId(`tutor:${index}`),
      first_name: firstNames[index]!, last_name: lastNames[index]!,
      phone: `0420${String(100000 + index)}`, email: email("tutor", index),
    })),
  });

  await tx.subjectOffering.createMany({
    data: classPlans.map(({ key, fee: { grade, subject_name, price_per_term }, location }) => ({
      subject_id: sampleId(`offering:${key}`), grade, subject_name, price_per_term, location,
    })),
    skipDuplicates: true,
  });
  // A fee-schedule offering may already exist. Reuse it without changing its
  // price or tutor, and keep the sample class independently identifiable.
  const offerings = await tx.subjectOffering.findMany({
    where: {
      subject_name: { in: ["Maths", "English", "Biology", "Science", "OC", "Selective"] },
      grade: { gte: 1, lte: 12 },
      location: { in: [...locations] },
    },
    select: { subject_id: true, subject_name: true, grade: true, location: true, price_per_term: true },
  });
  const offeringMap = new Map(offerings.map((offering) => [
    offeringKey(offering.subject_name, offering.grade, offering.location), offering,
  ]));
  await tx.classTime.createMany({
    data: classPlans.map((plan) => ({
      class_id: plan.class_id,
      offering_id: offeringMap.get(plan.key)!.subject_id,
      tutor_id: plan.tutor_id,
      day_of_week: plan.day_of_week, start_time: plan.start_time, end_time: plan.end_time,
      capacity: 18, active: true,
    })),
  });
  await tx.classTerm.createMany({
    data: classPlans.map((plan) => ({ class_id: plan.class_id, term_id: term.term_id })),
  });

  const students = Array.from({ length: STUDENT_COUNT }, (_, index) => {
    const grade = (index % 12) + 1;
    const location = locations[Math.floor(index / 12) % locations.length]!;
    return {
      student_id: sampleId(`student:${index}`),
      first_name: firstNames[index % firstNames.length]!,
      last_name: lastNames[(index * 3) % lastNames.length]!,
      student_mobile: `0400${String(100000 + index)}`, email: email("student", index),
      grade_at_school: grade, location,
      school: grade <= 6
        ? ["Cabramatta Public School", "Canley Vale Public School", "Parramatta Public School"][index % 3]!
        : ["Cabramatta High School", "Canley Vale High School", "Parramatta High School"][index % 3]!,
      suburb_of_home: ["Cabramatta", "Canley Vale", "Fairfield", "Parramatta", "Lidcombe"][index % 5]!,
      gender: index % 2 === 0 ? "F" as const : "M" as const,
      status: "active" as const,
      notes: index % 17 === 0 ? "Sample record: learning support discussed with parent." : null,
    };
  });
  await tx.student.createMany({ data: students });
  await tx.parent.createMany({
    data: Array.from({ length: PARENT_COUNT }, (_, index) => ({
      parent_id: sampleId(`parent:${index}`),
      first_name: firstNames[(index + 5) % firstNames.length]!,
      last_name: lastNames[(index * 7) % lastNames.length]!,
      parent_mobile: `0410${String(100000 + index)}`, email: email("parent", index),
    })),
  });
  await tx.studentParent.createMany({
    data: students.flatMap((student, index) => [
      { student_id: student.student_id, parent_id: sampleId(`parent:${index}`), relationship: "Parent" },
      ...(index % 3 === 0 ? [{
        student_id: student.student_id, parent_id: sampleId(`parent:${100 + (index % 20)}`), relationship: "Guardian",
      }] : []),
    ]),
  });

  const enrolments = students.flatMap((student, index) => {
    const grade = student.grade_at_school;
    const eligible = classPlans.filter((plan) => plan.fee.grade === grade && plan.location === student.location);
    const offset = Math.floor(index / 12) % eligible.length;
    return [eligible[offset]!, eligible[(offset + 1) % eligible.length]!].map((plan, position) => ({
      enrolment_id: sampleId(`enrolment:${index}:${position}`),
      student_id: student.student_id, class_id: plan.class_id, term_id: term.term_id,
      grade_at_enrolment: grade, enrolment_date: dateAfter(term.start_date, -7),
      status: index % 29 === 0 && position === 1 ? "pending" as const : "active" as const,
      amount_due: offeringMap.get(plan.key)!.price_per_term,
    }));
  });
  await tx.enrolment.createMany({
    data: enrolments.map(({ amount_due: _amountDue, ...enrolment }) => enrolment),
  });
  const attendance = enrolments.filter((enrolment) => enrolment.status === "active")
    .flatMap((enrolment, index) => Array.from({ length: 10 }, (_, weekIndex) => {
      const absent = (index * 11 + weekIndex * 7) % 13 === 0;
      return {
        student_id: enrolment.student_id, class_id: enrolment.class_id, term_id: term.term_id,
        week: weekIndex + 1, status: absent ? "absent" as const : "present" as const,
        notes: absent ? "Sample absence" : null,
      };
    }));
  await tx.attendance.createMany({ data: attendance });

  const payments = await tx.payment.createManyAndReturn({
    data: enrolments.map((enrolment, index) => {
      const status = index % 10 === 0 ? "unpaid" as const : index % 10 === 1 ? "partial" as const : "paid" as const;
      const due = Number(enrolment.amount_due);
      const followUp = status === "paid" ? null : dateAfter(term.start_date, 14 + (index % 7));
      return {
        enrolment_id: enrolment.enrolment_id, amount_due: due,
        amount_paid: status === "unpaid" ? 0 : status === "partial" ? due / 2 : due,
        payment_date: status === "unpaid" ? null : dateAfter(term.start_date, (index % 6) * 7 + 2),
        follow_up_date: followUp, is_trial_follow_up: status === "unpaid" && index % 30 === 0,
        payment_type: index % 3 === 0 ? "cash" as const : index % 3 === 1 ? "bank_transfer" as const : "other" as const,
        status, receipt: status === "unpaid" ? "" : `SAMPLE-${index + 1}`,
      };
    }),
  });
  await tx.paymentFollowUp.createMany({
    data: payments.flatMap((payment) => payment.follow_up_date ? [{
      payment_id: payment.payment_id, due_date: payment.follow_up_date,
      is_trial_follow_up: payment.is_trial_follow_up,
    }] : []),
    // Migrated databases create open follow-ups with a payment insert trigger.
    // Databases created with Prisma db push still need these rows.
    skipDuplicates: true,
  });
  console.log(`Seeded ${students.length} students, ${PARENT_COUNT} parents, ${TUTOR_COUNT} tutors, ${classPlans.length} classes, ${enrolments.length} enrolments, ${attendance.length} attendance records and ${payments.length} payments.`);
}

const cleanupOnly = process.argv.includes("--clean");
try {
  await prisma.$transaction(async (tx) => {
    await cleanSampleData(tx);
    if (!cleanupOnly) await seedSampleData(tx);
  }, { timeout: 60_000 });
  console.log(cleanupOnly ? "Sample data removed." : "Sample data seed complete.");
} catch (error) {
  console.error("Sample data operation failed:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
