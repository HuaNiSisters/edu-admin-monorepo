"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import {
  Attendance,
  ClassTimeWithSubjectAndTutor,
  Term,
} from "@/lib/api/types";
import { classService, smsService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";
import { useAuth } from "@/hooks/use-auth";
import { LoadingBar } from "@/components/loading-bar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { formatPhoneNumber, toSmsPhoneNumber } from "@/utils/phone-utils";
import { compareAttendanceStudents } from "@/utils/attendance-student-sort";
import { formatTime } from "@/utils/time-utils";
import {
  findAttendanceRecord,
  restoreAttendanceRecord,
  withAttendanceStatus,
} from "@/utils/attendance-records";
import type { SMSTemplateSummary, StudentSmsSend } from "@/lib/api/types/sms";
import { toast } from "sonner";
import AttendanceGrid, {
  type AttendanceGridClass,
  type AttendanceGridWeek,
} from "./attendance-grid";
import AttendanceSmsDialog from "./attendance-sms-dialog";
import { SelectionSummary } from "@/components/selection-summary";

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
  attendanceByClass: Record<string, Attendance[]>;
  studentMobile: string;
  school: string;
  parents: { firstName: string; lastName: string; mobile: string }[];
};

function weeksFor(term: Term, day: string): AttendanceGridWeek[] {
  const days: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  const first = new Date(term.start_date);
  const end = new Date(term.end_date);
  while (first.getDay() !== days[day.toLowerCase()] && first <= end)
    first.setDate(first.getDate() + 1);
  const today = new Date();
  const output: AttendanceGridWeek[] = [];
  for (
    let date = new Date(first), number = 1;
    date <= end;
    date.setDate(date.getDate() + 7), number += 1
  ) {
    const finish = new Date(date);
    finish.setDate(finish.getDate() + 6);
    output.push({
      number,
      date: new Date(date),
      isCurrentWeek: today >= date && today <= finish,
    });
  }
  return output;
}

const AttendanceFilteredResults = ({ classes, terms, filters }: Props) => {
  const { run, isPending } = useAsync();
  const { isUserAdmin, isUserReceptionist } = useAuth();
  const isAdmin = isUserAdmin();
  const canEditAttendance = isAdmin || isUserReceptionist();
  const [results, setResults] = useState<Result[]>([]);
  const [templates, setTemplates] = useState<SMSTemplateSummary[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesError, setTemplatesError] = useState("");
  const [studentSmsSends, setStudentSmsSends] = useState<StudentSmsSend[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [sending, setSending] = useState(false);
  const [smsStatusLoading, setSmsStatusLoading] = useState(false);
  const [smsStatusError, setSmsStatusError] = useState("");
  const term = terms.find((item) => item.term_id === filters.termId);
  const matchingClasses = useMemo(
    () =>
      classes.filter(
        (item) =>
          (!filters.days.length || filters.days.includes(item.day_of_week)) &&
          filters.grades.includes(String(item.grade)) &&
          filters.subjects.includes(item.subject_name ?? "") &&
          (!filters.startTime ||
            item.start_time.slice(0, 5) === filters.startTime) &&
          (!filters.locations.length ||
            filters.locations.includes(item.location ?? "")) &&
          (!filters.tutor.length || filters.tutor.includes(item.tutor ?? "")),
      ),
    [classes, filters],
  );

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setTemplatesLoading(true);
    setTemplatesError("");
    smsService
      .getSMSTemplatesAsync()
      .then((items) => {
        if (!cancelled)
          setTemplates(items.filter((item) => item.category === "general"));
      })
      .catch(() => {
        if (!cancelled) setTemplatesError("Unable to load general SMS templates.");
      })
      .finally(() => {
        if (!cancelled) setTemplatesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !term) {
      setStudentSmsSends([]);
      setSmsStatusError("");
      setSmsStatusLoading(false);
      return;
    }
    let cancelled = false;
    setSmsStatusLoading(true);
    setSmsStatusError("");
    smsService
      .getStudentSmsSendsAsync(term.term_id)
      .then((sends) => {
        if (!cancelled) {
          setStudentSmsSends(sends);
          setSmsStatusLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSmsStatusError(
            "Sent-message history is unavailable. Check that the backend API is running and connected to the database.",
          );
          setSmsStatusLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, term]);

  useEffect(() => {
    if (!term) return;
    run(async () => {
      const grouped = await Promise.all(
        matchingClasses.map(async (classData) => {
          const students =
            await classService.getEnrolmentsWithAttendanceByClassAndTermAsync(
              classData.class_id,
              term.term_id,
              true,
            );
          return students.map((student) => ({ classData, student }));
        }),
      );
      const byStudent = new Map<string, Result>();
      for (const { classData, student } of grouped.flat()) {
        const result = byStudent.get(student.studentId) ?? {
          studentId: student.studentId,
          firstName: student.firstName,
          lastName: student.lastName,
          studentMobile: student.studentMobile,
          school: student.school,
          parents: student.parents,
          attendanceByClass: {},
        };
        result.attendanceByClass[classData.class_id] =
          student.attendanceRecords;
        byStudent.set(student.studentId, result);
      }
      setResults([...byStudent.values()].sort(compareAttendanceStudents));
    });
  }, [isAdmin, matchingClasses, run, term]);

  const gridClasses: AttendanceGridClass[] = useMemo(
    () =>
      matchingClasses.map((classData) => ({
        classId: classData.class_id,
        label: `${classData.subject_name} · Grade ${classData.grade} · ${classData.day_of_week} ${classData.start_time} · ${formatValuesRemoveUnderscores(classData.location ?? "")}`,
        displayLabel: `${classData.grade != null ? `Y${classData.grade} ` : ""}${classData.subject_name ?? "Class"}\n${classData.day_of_week} ${formatTime(classData.start_time)}`,
        weeks: term ? weeksFor(term, classData.day_of_week) : [],
      })),
    [matchingClasses, term],
  );

  const toggleAttendance = async (
    studentId: string,
    classId: string,
    week: number,
  ) => {
    const row = results.find((item) => item.studentId === studentId);
    if (!row || !canEditAttendance || !filters.termId) return;
    const cell = { studentId, classId, termId: filters.termId, week };
    const previous = findAttendanceRecord(
      row.attendanceByClass[classId] ?? [],
      cell,
    );
    const status = previous?.status === "present" ? "absent" : "present";
    setResults((previous) =>
      previous.map((item) =>
        item.studentId !== studentId
          ? item
          : {
              ...item,
              attendanceByClass: {
                ...item.attendanceByClass,
                [classId]: withAttendanceStatus(
                  item.attendanceByClass[classId] ?? [],
                  cell,
                  status,
                ),
              },
            },
      ),
    );
    try {
      await classService.updateStudentAttendanceInClassAndTermPerWeekAsync(
        studentId,
        classId,
        cell.termId,
        week,
        status,
      );
    } catch (error) {
      setResults((items) =>
        items.map((item) =>
          item.studentId !== studentId
            ? item
            : {
                ...item,
                attendanceByClass: {
                  ...item.attendanceByClass,
                  [classId]: restoreAttendanceRecord(
                    item.attendanceByClass[classId] ?? [],
                    cell,
                    previous,
                  ),
                },
              },
        ),
      );
      throw error;
    }
  };

  const selectedCount = results.filter((student) =>
    selectedStudentIds.has(student.studentId),
  ).length;
  const toggleSelected = (studentId: string, selected: boolean) =>
    setSelectedStudentIds((previous) => {
      const next = new Set(previous);
      if (selected) next.add(studentId);
      else next.delete(studentId);
      return next;
    });
  const studentHasTemplateSend = (row: Result, templateId: string) => {
    const phone = toSmsPhoneNumber(row.parents[0]?.mobile || row.studentMobile);
    return Boolean(
      phone &&
      studentSmsSends.some(
        (send) =>
          send.student_id === row.studentId &&
          send.term_id === filters.termId &&
          send.template_id === templateId &&
          toSmsPhoneNumber(send.phone_number) === phone,
      ),
    );
  };

  const sendToSelected = async () => {
    const template = templates.find((item) => item.id === selectedTemplateId);
    const selected = results.filter((student) =>
      selectedStudentIds.has(student.studentId),
    );
    if (!template || !selected.length) return;
    setSending(true);
    let sentCount = 0;
    for (const student of selected) {
      const parent = student.parents[0];
      const phone = toSmsPhoneNumber(parent?.mobile || student.studentMobile);
      if (!phone) continue;
      const fullName = `${student.firstName} ${student.lastName}`.trim();
      const values: Record<string, string> = {
        "student.full_name": fullName,
        "student.first_name": student.firstName,
        "student.last_name": student.lastName,
        "student.mobile": student.studentMobile,
        "parent1.full_name": parent
          ? `${parent.firstName} ${parent.lastName}`.trim()
          : "",
        "parent1.first_name": parent?.firstName ?? "",
        "parent1.last_name": parent?.lastName ?? "",
        "parent1.phone": parent?.mobile ?? "",
      };
      if (template.variables.some((variable) => !values[variable]?.trim()))
        continue;
      try {
        await smsService.sendSMSTemplateAsync(
          template.id,
          phone,
          Object.fromEntries(
            template.variables.map((variable) => [variable, values[variable]]),
          ),
          undefined,
          { studentId: student.studentId, termId: filters.termId },
        );
        sentCount += 1;
        setStudentSmsSends((previous) => [
          ...previous.filter(
            (send) =>
              !(
                send.student_id === student.studentId &&
                send.term_id === filters.termId &&
                send.template_id === template.id &&
                send.phone_number === phone
              ),
          ),
          {
            student_id: student.studentId,
            term_id: filters.termId,
            template_id: template.id,
            phone_number: phone,
            sent_at: new Date().toISOString(),
          },
        ]);
      } catch {
        // Continue sending to the remaining selected students.
      }
    }
    setSending(false);
    if (sentCount)
      toast.success(
        `Message sent to ${sentCount} student${sentCount === 1 ? "" : "s"}.`,
      );
    else
      toast.error(
        "No messages were sent. Check the selected students' phone numbers and template details.",
      );
  };

  return (
    <section className="space-y-2">
      <LoadingBar isLoading={isPending} />
      {matchingClasses.length === 0 ? (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">
          No classes match the selected filters.
        </p>
      ) : results.length === 0 && !isPending ? (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">
          No students are enrolled in the matching classes for Term {term?.name}{" "}
          {term?.year}.
        </p>
      ) : (
        <AttendanceGrid
          groupByClass
          classes={gridClasses}
          students={results}
          isAdmin={isAdmin}
          readOnly={!canEditAttendance}
          selectedStudentIds={selectedStudentIds}
          onToggleStudent={toggleSelected}
          onToggleAll={(selected) =>
            setSelectedStudentIds(
              selected
                ? new Set(results.map((student) => student.studentId))
                : new Set(),
            )
          }
          onToggleAttendance={toggleAttendance}
          renderStudentCell={(student) => (
            <div className="space-y-0.5">
              <Link
                href={`/student/${student.studentId}`}
                title={`${student.firstName} ${student.lastName}`}
                className="block truncate font-medium leading-6 hover:underline"
              >
                {student.firstName} {student.lastName}
              </Link>
              {isAdmin && (
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {templates.map((template) => (
                    <div
                      key={template.id}
                      className="inline-flex min-w-0 max-w-full items-center gap-1"
                    >
                      <span className="truncate" title={template.name}>
                        {template.name}:
                      </span>
                      {studentHasTemplateSend(student, template.id) ? (
                        <Check
                          className="size-3.5 text-green-600"
                          aria-label="Sent"
                        />
                      ) : (
                        <X
                          className="size-3.5 text-destructive"
                          aria-label="Not sent"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          toolbar={
            isAdmin ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SelectionSummary count={selectedCount} onClear={() => setSelectedStudentIds(new Set())} />
                <AttendanceSmsDialog
                  students={results}
                  selectedIds={selectedStudentIds}
                  templates={templates}
                  templatesLoading={templatesLoading}
                  templatesError={templatesError}
                  termId={filters.termId}
                  previousSends={studentSmsSends}
                  historyLoading={smsStatusLoading}
                  historyError={smsStatusError}
                  onSent={(sends) =>
                    setStudentSmsSends((previous) => [
                      ...previous.filter(
                        (item) =>
                          !sends.some(
                            (send) =>
                              send.student_id === item.student_id &&
                              send.term_id === item.term_id &&
                              send.template_id === item.template_id &&
                              send.phone_number === item.phone_number,
                          ),
                      ),
                      ...sends,
                    ])
                  }
                />
                {smsStatusError && (
                  <span className="text-sm text-destructive" role="alert">
                    {smsStatusError}
                  </span>
                )}
              </div>
            ) : null
          }
        />
      )}
    </section>
  );
};

export default AttendanceFilteredResults;
