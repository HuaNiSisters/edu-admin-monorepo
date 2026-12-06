"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Attendance, ClassTimeWithSubjectAndTutor, Term } from "@/lib/api/types";
import { classService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";
import { LoadingBar } from "@/components/loading-bar";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";

type AttendanceFilters = {
  days: string[];
  grades: string[];
  subjects: string[];
  startTime: string;
  locations: string[];
  tutor: string[];
  termId: string;
};

type Props = {
  classes: ClassTimeWithSubjectAndTutor[];
  terms: Term[];
  filters: AttendanceFilters;
};

type Result = {
  studentId: string;
  firstName: string;
  lastName: string;
  classData: ClassTimeWithSubjectAndTutor;
  attendanceRecords: Attendance[];
};

type Week = { number: number; date: Date; current: boolean };

function weeksFor(term: Term, day: string): Week[] {
  const days: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const first = new Date(term.start_date);
  const end = new Date(term.end_date);
  while (first.getDay() !== days[day.toLowerCase()] && first <= end) first.setDate(first.getDate() + 1);
  const today = new Date();
  const output: Week[] = [];
  for (let date = new Date(first), number = 1; date <= end; date.setDate(date.getDate() + 7), number += 1) {
    const finish = new Date(date);
    finish.setDate(finish.getDate() + 6);
    output.push({ number, date: new Date(date), current: today >= date && today <= finish });
  }
  return output;
}

const AttendanceFilteredResults = ({ classes, terms, filters }: Props) => {
  const { run, isPending } = useAsync();
  const [results, setResults] = useState<Result[]>([]);
  const term = terms.find((item) => item.term_id === filters.termId);
  const matchingClasses = useMemo(() => classes.filter((item) =>
    filters.days.includes(item.day_of_week) &&
    filters.grades.includes(String(item.grade)) &&
    filters.subjects.includes(item.subject_name ?? "") &&
    item.start_time.slice(0, 5) === filters.startTime &&
    filters.locations.includes(item.location ?? "") &&
    filters.tutor.includes(item.tutor ?? "")
  ), [classes, filters]);

  useEffect(() => {
    if (!term) return;
    run(async () => {
      const grouped = await Promise.all(matchingClasses.map(async (classData) => {
        const students = await classService.getEnrolmentsWithAttendanceByClassAndTermAsync(classData.class_id, term.term_id);
        return students.map((student) => ({
          studentId: student.studentId,
          firstName: student.firstName,
          lastName: student.lastName,
          classData,
          attendanceRecords: student.attendanceRecords,
        }));
      }));
      setResults(grouped.flat().sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)));
    });
  }, [matchingClasses, run, term]);

  const weeksByClass = useMemo(() => new Map(matchingClasses.map((classData) => [classData.class_id, term ? weeksFor(term, classData.day_of_week) : []])), [matchingClasses, term]);

  const toggleAttendance = async (row: Result, week: number) => {
    const current = row.attendanceRecords.find((record) => record.week === week);
    const status = current?.status === "present" ? "absent" : "present";
    setResults((previous) => previous.map((item) => item.studentId === row.studentId && item.classData.class_id === row.classData.class_id
      ? { ...item, attendanceRecords: current
        ? item.attendanceRecords.map((record) => record.week === week ? { ...record, status } : record)
        : [...item.attendanceRecords, { attendance_id: "", student_id: row.studentId, class_id: row.classData.class_id, term_id: filters.termId, week, status, notes: null }] }
      : item));
    await classService.updateStudentAttendanceInClassAndTermPerWeekAsync(row.studentId, row.classData.class_id, filters.termId, week, status);
  };

  return (
    <section className="space-y-2">
      <LoadingBar isLoading={isPending} />
      {matchingClasses.length === 0 ? (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">No classes match the selected filters.</p>
      ) : results.length === 0 && !isPending ? (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">No students are enrolled in the matching classes for Term {term?.name} {term?.year}.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-primary-foreground p-2">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="min-w-[180px]">Student</TableHead>
              <TableHead className="min-w-[260px]">Class</TableHead>
              {Array.from({ length: Math.max(0, ...Array.from(weeksByClass.values(), (weeks) => weeks.length)) }, (_, index) => <TableHead key={index} className="text-center">Week {index + 1}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{results.map((row) => {
              const weeks = weeksByClass.get(row.classData.class_id) ?? [];
              return <TableRow key={`${row.studentId}-${row.classData.class_id}`}>
                <TableCell><Link href={`/student/${row.studentId}`} className="hover:underline">{row.firstName} {row.lastName}</Link></TableCell>
                <TableCell>{row.classData.subject_name} · Grade {row.classData.grade} · {row.classData.day_of_week} {row.classData.start_time} · {formatValuesRemoveUnderscores(row.classData.location ?? "")}</TableCell>
                {weeks.map((week) => {
                  const record = row.attendanceRecords.find((item) => item.week === week.number);
                  return <TableCell key={week.number} className="text-center">
                    <div className="flex flex-col items-center gap-1"><Checkbox checked={record?.status === "present"} aria-label={`${row.firstName} ${row.lastName}, week ${week.number}: ${record?.status ?? "unmarked"}`} onCheckedChange={() => void toggleAttendance(row, week.number)} /><span className={`text-xs text-muted-foreground ${week.current ? "font-semibold" : ""}`}>{week.date.toLocaleDateString("en-AU", { day: "2-digit", month: "short" })}</span></div>
                  </TableCell>;
                })}
              </TableRow>;
            })}</TableBody>
          </Table>
        </div>
      )}
    </section>
  );
};

export default AttendanceFilteredResults;
