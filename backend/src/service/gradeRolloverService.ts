import { prisma } from "../lib/prisma.js";

const SYDNEY_TIME_ZONE = "Australia/Sydney";
const ROLLOVER_ACTIVATION_DATE = process.env.GRADE_ROLLOVER_START_DATE ?? "2027-01-11";
const MAX_SCHOOL_GRADE = 12;

type RolloverTerm = {
  term_id: string;
  year: number;
  name: number;
  start_date: Date;
  end_date: Date;
};

type PlannedMove = {
  student_id: string;
  class_id: string;
  term_id: string;
  enrolment_date: Date;
  status: "active";
};

type ClassRolloverPlan = {
  moves: PlannedMove[];
  alreadyEnrolled: number;
  review: Array<{ student_id: string; subject: string; fromGrade: number; reason: string }>;
  considered: number;
};

export function dateKeyInSydney(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SYDNEY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function utcDayRange(dateKey: string) {
  const start = new Date(`${dateKey}T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

export function isScienceOrBiology(subjectName: string): boolean {
  return /\b(science|biology)\b/i.test(subjectName);
}

export function isEligibleForClassRollover(input: {
  term: number;
  subjectName: string;
  classGrade: number;
  studentStatus: string | null;
}): boolean {
  if (input.studentStatus === "inactive" || input.classGrade >= MAX_SCHOOL_GRADE) return false;
  const isScience = isScienceOrBiology(input.subjectName);
  return input.term === 4 ? isScience : input.term === 5 && !isScience;
}

async function planClassRollover(term: RolloverTerm): Promise<ClassRolloverPlan> {
  const sourceTerm = await prisma.term.findUnique({
    where: { year_name: { year: term.year, name: term.name - 1 } },
    select: { term_id: true },
  });
  if (!sourceTerm) {
    return { moves: [], alreadyEnrolled: 0, review: [], considered: 0 };
  }

  const sourceEnrolments = await prisma.enrolment.findMany({
    where: { term_id: sourceTerm.term_id, status: "active" },
    include: {
      student: { select: { status: true } },
      class: {
        include: { subject_offering: { include: { classTimes: { where: { active: true } } } } },
      },
    },
  });

  const candidates = sourceEnrolments.filter((enrolment) => {
    return isEligibleForClassRollover({
      term: term.name,
      subjectName: enrolment.class.subject_offering.subject_name,
      classGrade: enrolment.class.subject_offering.grade,
      studentStatus: enrolment.student.status,
    });
  });
  const studentIds = [...new Set(candidates.map((enrolment) => enrolment.student_id))];
  const existingTargetEnrolments = studentIds.length
    ? await prisma.enrolment.findMany({
      where: { term_id: term.term_id, student_id: { in: studentIds } },
      select: { student_id: true, class_id: true, status: true },
    })
    : [];
  const existingTargetKeys = new Map(
    existingTargetEnrolments.map((enrolment) => [
      `${enrolment.student_id}:${enrolment.class_id}`,
      enrolment.status,
    ]),
  );

  const plan: ClassRolloverPlan = {
    moves: [],
    alreadyEnrolled: 0,
    review: [],
    considered: candidates.length,
  };

  for (const enrolment of candidates) {
    const sourceClass = enrolment.class;
    const offering = sourceClass.subject_offering;
    const nextGrade = offering.grade + 1;
    const nextOfferings = await prisma.subjectOffering.findMany({
      where: {
        subject_name: offering.subject_name,
        grade: nextGrade,
        location: offering.location,
      },
      include: { classTimes: { where: { active: true } } },
    });
    const nextClasses = nextOfferings.flatMap((nextOffering) => nextOffering.classTimes);
    const exactMatches = nextClasses.filter((candidate) =>
      candidate.day_of_week === sourceClass.day_of_week
      && candidate.start_time === sourceClass.start_time
      && candidate.end_time === sourceClass.end_time,
    );

    if (exactMatches.length !== 1) {
      plan.review.push({
        student_id: enrolment.student_id,
        subject: offering.subject_name,
        fromGrade: offering.grade,
        reason: exactMatches.length === 0 ? "no matching next-grade class" : "multiple matching next-grade classes",
      });
      continue;
    }

    const targetClass = exactMatches[0]!;
    const targetKey = `${enrolment.student_id}:${targetClass.class_id}`;
    const existingStatus = existingTargetKeys.get(targetKey);
    if (existingStatus === "active") {
      plan.alreadyEnrolled += 1;
      continue;
    }
    if (existingStatus) {
      plan.review.push({
        student_id: enrolment.student_id,
        subject: offering.subject_name,
        fromGrade: offering.grade,
        reason: `matching class already has a ${existingStatus} enrolment`,
      });
      continue;
    }

    existingTargetKeys.set(targetKey, "active");
    plan.moves.push({
      student_id: enrolment.student_id,
      class_id: targetClass.class_id,
      term_id: term.term_id,
      enrolment_date: term.start_date,
      status: "active",
    });
  }

  return plan;
}

export async function runGradeRollover(options: {
  dateKey?: string;
  dryRun?: boolean;
} = {}) {
  const dateKey = options.dateKey ?? dateKeyInSydney(new Date());
  const dryRun = options.dryRun ?? false;

  const parsedDate = new Date(`${dateKey}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    || Number.isNaN(parsedDate.getTime())
    || parsedDate.toISOString().slice(0, 10) !== dateKey
  ) {
    throw new Error("Date must use YYYY-MM-DD format");
  }
  if (dateKey < ROLLOVER_ACTIVATION_DATE) {
    return { date: dateKey, dryRun, activationDate: ROLLOVER_ACTIVATION_DATE, events: [] };
  }

  const { start, end } = utcDayRange(dateKey);
  const [startingTerms, endingTerm5s] = await Promise.all([
    prisma.term.findMany({
      where: {
        start_date: { gte: start, lt: end },
        year: { gte: Number(ROLLOVER_ACTIVATION_DATE.slice(0, 4)) },
        name: { in: [1, 4, 5] },
      },
      orderBy: [{ year: "asc" }, { name: "asc" }],
    }),
    prisma.term.findMany({
      where: {
        end_date: { gte: start, lt: end },
        year: { gte: Number(ROLLOVER_ACTIVATION_DATE.slice(0, 4)) },
        name: 5,
      },
      orderBy: [{ year: "asc" }],
    }),
  ]);
  const scheduledEvents = [
    ...startingTerms.map((term) => ({ term, trigger: "term_start" as const })),
    ...endingTerm5s.map((term) => ({ term, trigger: "term5_end" as const })),
  ];

  const events = [];
  for (const scheduledEvent of scheduledEvents) {
    const { term, trigger } = scheduledEvent;
    const rolloverKey = trigger === "term5_end"
      ? `${term.year}-term-5-grade-12-archive`
      : `${term.year}-term-${term.name}`;
    const previousRun = await prisma.gradeRolloverRun.findUnique({ where: { rollover_key: rolloverKey } });
    if (previousRun) {
      events.push({ term: term.name, year: term.year, status: "already_processed" });
      continue;
    }

    if (trigger === "term5_end") {
      const studentsToArchive = await prisma.student.count({
        where: {
          grade_at_school: MAX_SCHOOL_GRADE,
          OR: [{ status: null }, { status: "active" }],
        },
      });
      const classesToArchive = await prisma.classTime.count({
        where: { active: true, subject_offering: { grade: MAX_SCHOOL_GRADE } },
      });
      const result = {
        term: term.name,
        year: term.year,
        action: "archive_grade_12",
        studentsToArchive,
        classesToArchive,
        status: dryRun ? "preview" : "completed",
      };

      if (!dryRun) {
        await prisma.$transaction(async (tx) => {
          const gate = await tx.gradeRolloverRun.createMany({
            data: [{
              rollover_key: rolloverKey,
              details: { action: "archive_grade_12", studentsToArchive, classesToArchive },
            }],
            skipDuplicates: true,
          });
          if (gate.count === 0) return;
          await tx.student.updateMany({
            where: {
              grade_at_school: MAX_SCHOOL_GRADE,
              OR: [{ status: null }, { status: "active" }],
            },
            data: { status: "inactive" },
          });
          await tx.classTime.updateMany({
            where: { active: true, subject_offering: { grade: MAX_SCHOOL_GRADE } },
            data: { active: false },
          });
        });
      }
      events.push(result);
      continue;
    }

    if (term.name === 1) {
      const eligible = await prisma.student.count({ where: { grade_at_school: { lt: MAX_SCHOOL_GRADE } } });
      const gradeTwelve = await prisma.student.count({ where: { grade_at_school: { gte: MAX_SCHOOL_GRADE } } });
      const result = {
        term: term.name,
        year: term.year,
        action: "promote_school_grades",
        eligibleStudents: eligible,
        gradeTwelveForReview: gradeTwelve,
        status: dryRun ? "preview" : "completed",
      };

      if (!dryRun) {
        await prisma.$transaction(async (tx) => {
          const gate = await tx.gradeRolloverRun.createMany({
            data: [{ rollover_key: rolloverKey, details: { action: "promote_school_grades", eligible, gradeTwelve } }],
            skipDuplicates: true,
          });
          if (gate.count === 0) return;
          await tx.student.updateMany({
            where: { grade_at_school: { lt: MAX_SCHOOL_GRADE } },
            data: { grade_at_school: { increment: 1 } },
          });
        });
      }
      events.push(result);
      continue;
    }

    const classPlan = await planClassRollover(term);
    const result = {
      term: term.name,
      year: term.year,
      action: term.name === 4 ? "roll_science_biology" : "roll_other_classes",
      sourceEnrolments: classPlan.considered,
      plannedMoves: classPlan.moves.length,
      alreadyEnrolled: classPlan.alreadyEnrolled,
      review: classPlan.review,
      status: dryRun ? "preview" : "completed",
    };

    if (!dryRun) {
      await prisma.$transaction(async (tx) => {
        const gate = await tx.gradeRolloverRun.createMany({
          data: [{
            rollover_key: rolloverKey,
            details: {
              action: result.action,
              sourceEnrolments: result.sourceEnrolments,
              plannedMoves: result.plannedMoves,
              alreadyEnrolled: result.alreadyEnrolled,
              review: result.review,
            },
          }],
          skipDuplicates: true,
        });
        if (gate.count === 0) return;
        if (classPlan.moves.length) {
          await tx.enrolment.createMany({ data: classPlan.moves, skipDuplicates: true });
        }
      });
    }
    events.push(result);
  }

  return { date: dateKey, dryRun, activationDate: ROLLOVER_ACTIVATION_DATE, events };
}
