import { prisma } from "../lib/prisma.js";

const SYDNEY_TIME_ZONE = "Australia/Sydney";
const ROLLOVER_ACTIVATION_DATE = process.env.GRADE_ROLLOVER_START_DATE ?? "2026-12-13";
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
  offeringsToAdvance: string[];
  alreadyEnrolled: number;
  review: Array<{ student_id: string; subject: string; fromGrade: number; reason: string }>;
  considered: number;
  skippedGrade12: number;
  nextTerm: RolloverTerm | null;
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

async function planNextTermEnrolments(term: RolloverTerm): Promise<ClassRolloverPlan> {
  const nextTermYear = term.name === 5 ? term.year + 1 : term.year;
  const nextTermName = term.name === 5 ? 1 : term.name + 1;
  const nextTerm = await prisma.term.findUnique({
    where: { year_name: { year: nextTermYear, name: nextTermName } },
  });
  const sourceEnrolments = await prisma.enrolment.findMany({
    where: { term_id: term.term_id, status: "active" },
    include: {
      student: { select: { status: true, grade_at_school: true } },
      class: { include: { subject_offering: true } },
    },
  });

  const isGradeTwelveEnrolment = (enrolment: (typeof sourceEnrolments)[number]) =>
    enrolment.student.grade_at_school >= MAX_SCHOOL_GRADE
    || enrolment.class.subject_offering.grade >= MAX_SCHOOL_GRADE;
  const shouldSkipGrade12 = (enrolment: (typeof sourceEnrolments)[number]) => {
    const isScience = isScienceOrBiology(enrolment.class.subject_offering.subject_name);
    return isGradeTwelveEnrolment(enrolment)
      && ((term.name === 4 && isScience) || term.name === 5);
  };
  const skippedGrade12 = sourceEnrolments.filter(shouldSkipGrade12).length;
  const candidates = sourceEnrolments.filter((enrolment) => {
    return enrolment.student.status !== "inactive" && !shouldSkipGrade12(enrolment);
  });

  if (!nextTerm) {
    return {
      moves: [],
      offeringsToAdvance: [],
      alreadyEnrolled: 0,
      review: candidates.map((enrolment) => ({
        student_id: enrolment.student_id,
        subject: enrolment.class.subject_offering.subject_name,
        fromGrade: enrolment.class.subject_offering.grade,
        reason: `missing Term ${nextTermName} ${nextTermYear} record`,
      })),
      considered: candidates.length,
      skippedGrade12,
      nextTerm: null,
    };
  }

  const studentIds = [...new Set(candidates.map((enrolment) => enrolment.student_id))];
  const existingTargetEnrolments = studentIds.length
    ? await prisma.enrolment.findMany({
      where: { term_id: nextTerm.term_id, student_id: { in: studentIds } },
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
    offeringsToAdvance: [],
    alreadyEnrolled: 0,
    review: [],
    considered: candidates.length,
    skippedGrade12,
    nextTerm,
  };
  const offeringsToAdvance = new Set<string>();

  for (const enrolment of candidates) {
    const sourceClass = enrolment.class;
    const offering = sourceClass.subject_offering;
    const shouldAdvance = isEligibleForClassRollover({
      term: nextTerm.name,
      subjectName: offering.subject_name,
      classGrade: offering.grade,
      studentStatus: enrolment.student.status,
    });
    if (!sourceClass.active) {
      plan.review.push({
        student_id: enrolment.student_id,
        subject: offering.subject_name,
        fromGrade: offering.grade,
        reason: "source class is inactive",
      });
      continue;
    }

    if (shouldAdvance) offeringsToAdvance.add(offering.subject_id);

    const targetClassId = sourceClass.class_id;
    const targetKey = `${enrolment.student_id}:${targetClassId}`;
    const existingStatus = existingTargetKeys.get(targetKey);
    if (existingStatus) {
      plan.alreadyEnrolled += 1;
      continue;
    }

    existingTargetKeys.set(targetKey, "active");
    plan.moves.push({
      student_id: enrolment.student_id,
      class_id: targetClassId,
      term_id: nextTerm.term_id,
      enrolment_date: nextTerm.start_date,
      status: "active",
    });
  }

  plan.offeringsToAdvance = [...offeringsToAdvance];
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
  const [startingTerms, endingTerms] = await Promise.all([
    prisma.term.findMany({
      where: {
        start_date: { gte: start, lt: end },
        year: { gte: Number(ROLLOVER_ACTIVATION_DATE.slice(0, 4)) },
        name: 1,
      },
      orderBy: [{ year: "asc" }, { name: "asc" }],
    }),
    prisma.term.findMany({
      where: {
        end_date: { gte: start, lt: end },
        year: { gte: Number(ROLLOVER_ACTIVATION_DATE.slice(0, 4)) },
      },
      orderBy: [{ year: "asc" }, { name: "asc" }],
    }),
  ]);
  const scheduledEvents = [
    ...startingTerms.map((term) => ({ term, trigger: "term_start" as const })),
    ...endingTerms.map((term) => ({ term, trigger: "term_end" as const })),
  ];

  const events = [];
  for (const scheduledEvent of scheduledEvents) {
    const { term, trigger } = scheduledEvent;
    const rolloverKey = trigger === "term_start"
      ? `${term.year}-term-${term.name}`
      : term.name === 5
        ? `${term.year}-term-5-grade-12-archive`
        : `${term.year}-term-${term.name}-end-enrolments`;
    const previousRun = await prisma.gradeRolloverRun.findUnique({ where: { rollover_key: rolloverKey } });
    if (previousRun) {
      events.push({ term: term.name, year: term.year, status: "already_processed" });
      continue;
    }

    if (trigger === "term_start" && term.name === 1) {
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

    const classPlan = await planNextTermEnrolments(term);
    const studentsToArchive = term.name === 5
      ? await prisma.student.count({
        where: {
          grade_at_school: MAX_SCHOOL_GRADE,
          OR: [{ status: null }, { status: "active" }],
        },
      })
      : 0;
    const classesToArchive = term.name === 5
      ? await prisma.classTime.count({
        where: { active: true, subject_offering: { grade: MAX_SCHOOL_GRADE } },
      })
      : 0;
    const result = {
      term: term.name,
      year: term.year,
      nextTerm: classPlan.nextTerm
        ? { term: classPlan.nextTerm.name, year: classPlan.nextTerm.year }
        : null,
      action: "create_next_term_enrolments",
      plannedClassUpgrades: classPlan.offeringsToAdvance.length,
      sourceEnrolments: classPlan.considered,
      plannedEnrolments: classPlan.moves.length,
      alreadyEnrolled: classPlan.alreadyEnrolled,
      skippedGrade12Enrolments: classPlan.skippedGrade12,
      review: classPlan.review,
      studentsToArchive,
      classesToArchive,
      status: dryRun ? "preview" : "completed",
    };

    if (!dryRun) {
      await prisma.$transaction(async (tx) => {
        const gate = await tx.gradeRolloverRun.createMany({
          data: [{
            rollover_key: rolloverKey,
            details: {
              action: result.action,
              nextTerm: result.nextTerm,
              plannedClassUpgrades: result.plannedClassUpgrades,
              sourceEnrolments: result.sourceEnrolments,
              plannedEnrolments: result.plannedEnrolments,
              alreadyEnrolled: result.alreadyEnrolled,
              skippedGrade12Enrolments: result.skippedGrade12Enrolments,
              review: result.review,
              studentsToArchive,
              classesToArchive,
            },
          }],
          skipDuplicates: true,
        });
        if (gate.count === 0) return;
        if (classPlan.offeringsToAdvance.length) {
          await tx.subjectOffering.updateMany({
            where: {
              subject_id: { in: classPlan.offeringsToAdvance },
              grade: { lt: MAX_SCHOOL_GRADE },
            },
            data: { grade: { increment: 1 } },
          });
        }
        if (classPlan.moves.length) {
          await tx.enrolment.createMany({ data: classPlan.moves, skipDuplicates: true });
        }
        if (term.name === 5) {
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
        }
      });
    }
    events.push(result);
  }

  return { date: dateKey, dryRun, activationDate: ROLLOVER_ACTIVATION_DATE, events };
}
