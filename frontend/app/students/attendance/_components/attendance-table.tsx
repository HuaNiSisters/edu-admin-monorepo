"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ClassTimeWithSubjectAndTutor,
  Term,
  Attendance,
} from "@/lib/api/types";
import { useAsync } from "@/hooks/use-async";
import { classService } from "@/lib/services";
import { LoadingBar } from "@/components/loading-bar";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { smsService } from "@/lib/services";
import type { SMSTemplateSummary, StudentSmsSend } from "@/lib/api/types/sms";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toSmsPhoneNumber } from "@/utils/phone-utils";
import { compareAttendanceStudents } from "@/utils/attendance-student-sort";
import { findAttendanceRecord, restoreAttendanceRecord, withAttendanceStatus } from "@/utils/attendance-records";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import AttendanceGrid, { type AttendanceGridClass, type AttendanceGridStudent } from "./attendance-grid";
import AttendanceSmsDialog from "./attendance-sms-dialog";
import { SelectionSummary } from "@/components/selection-summary";

export type AttendanceStatus = "present" | "absent" | null;

type StudentAttendanceRow = {
  studentId: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  studentMobile: string;
  school: string;
  parents: { firstName: string; lastName: string; mobile: string }[];
  attendanceRecords: Attendance[];
};

interface AttendanceTableProps {
  classData: ClassTimeWithSubjectAndTutor | undefined;
  term: Partial<Term> | undefined;
}

type WeekInfo = {
  week: number;
  lessonDate: Date;
  weekStart: Date;
  weekEnd: Date;
  isCurrentWeek: boolean;
};

const DAY_MAP: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function generateWeeks(
  termStart: string,
  termEnd: string,
  classDay: string,
  today: Date = new Date(),
) {
  const result: WeekInfo[] = [];

  const start = new Date(termStart);
  const end = new Date(termEnd);
  const targetDay = DAY_MAP[classDay.toLowerCase()];

  // 1. find FIRST valid class date inside term
  const firstClass = new Date(start);

  while (firstClass.getDay() !== targetDay) {
    firstClass.setDate(firstClass.getDate() + 1);
  }

  // IMPORTANT FIX: ensure it's inside term range
  if (firstClass < start) {
    firstClass.setDate(firstClass.getDate() + 7);
  }

  const current = new Date(firstClass);
  let week = 1;

  // 2. STRICT boundary check (this is the fix)
  while (current <= end) {
    const weekStart = new Date(current);
    const weekEnd = new Date(current);
    weekEnd.setDate(weekEnd.getDate() + 6);

    if (weekStart > end) break;

    const isCurrentWeek = today >= weekStart && today <= weekEnd;

    result.push({
      week,
      lessonDate: new Date(weekStart),
      weekStart,
      weekEnd,
      isCurrentWeek,
    });

    current.setDate(current.getDate() + 7);
    week++;
  }

  return result;
}

const AttendanceTable = ({ classData, term }: AttendanceTableProps) => {
  const { run, isPending } = useAsync();
  const { isUserAdmin, isUserReceptionist } = useAuth();
  const isAdmin = isUserAdmin();
  const canEditAttendance = isAdmin || isUserReceptionist();
  const [generalTemplates, setGeneralTemplates] = useState<SMSTemplateSummary[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesError, setTemplatesError] = useState("");
  const [studentSmsSends, setStudentSmsSends] = useState<StudentSmsSend[]>([]);
  const [smsStatusError, setSmsStatusError] = useState("");
  const [smsStatusLoading, setSmsStatusLoading] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [sending, setSending] = useState(false);
  const [studentAndAttendanceMap, setStudentAndAttendanceMap] = useState<
    StudentAttendanceRow[]
  >([]);

  useEffect(() => {
    if (!isAdmin) {
      setGeneralTemplates([]);
      return;
    }
    let cancelled = false;
    setTemplatesLoading(true);
    setTemplatesError("");
    smsService.getSMSTemplatesAsync().then((templates) => {
      if (!cancelled) setGeneralTemplates(templates.filter((template) => template.category === "general"));
    }).catch(() => {
      if (!cancelled) setTemplatesError("Unable to load general SMS templates.");
    }).finally(() => {
      if (!cancelled) setTemplatesLoading(false);
    });
    return () => { cancelled = true; };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !term?.term_id) {
      setStudentSmsSends([]);
      setSmsStatusError("");
      return;
    }
    let cancelled = false;
    setSmsStatusError("");
    setSmsStatusLoading(true);
    smsService.getStudentSmsSendsAsync(term.term_id).then((sends) => {
      if (!cancelled) setStudentSmsSends(sends);
    }).catch(() => {
      if (!cancelled) setSmsStatusError("Sent-message history is unavailable. Check that the backend API is running and connected to the database.");
    }).finally(() => { if (!cancelled) setSmsStatusLoading(false); });
    return () => { cancelled = true; };
  }, [isAdmin, term?.term_id]);

  const studentHasTemplateSend = (student: StudentAttendanceRow, templateId: string) => {
    const phone = toSmsPhoneNumber(student.parents[0]?.mobile || student.studentMobile);
    return Boolean(phone && studentSmsSends.some((send) => send.student_id === student.studentId && send.term_id === term?.term_id && send.template_id === templateId && toSmsPhoneNumber(send.phone_number) === phone));
  };

  async function sendToSelected() {
    const template = generalTemplates.find((item) => item.id === selectedTemplateId);
    const selected = studentAndAttendanceMap.filter((student) => selectedStudentIds.has(student.studentId));
    const termId = term?.term_id;
    if (!template || !selected.length || !termId) return;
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
        "parent1.full_name": parent ? `${parent.firstName} ${parent.lastName}`.trim() : "",
        "parent1.first_name": parent?.firstName ?? "",
        "parent1.last_name": parent?.lastName ?? "",
        "parent1.phone": parent?.mobile ?? "",
      };
      if (template.variables.some((variable) => !values[variable]?.trim())) continue;
      try {
        await smsService.sendSMSTemplateAsync(
          template.id,
          phone,
          Object.fromEntries(template.variables.map((variable) => [variable, values[variable]])),
          undefined,
          { studentId: student.studentId, termId },
        );
        sentCount += 1;
        setStudentSmsSends((previous) => [
          ...previous.filter((send) => !(send.student_id === student.studentId && send.term_id === termId && send.template_id === template.id && send.phone_number === phone)),
          { student_id: student.studentId, term_id: termId, template_id: template.id, phone_number: phone, sent_at: new Date().toISOString() },
        ]);
      } catch {
        // Keep sending to the remaining selected students.
      }
    }
    setSending(false);
    if (sentCount) toast.success(`Message sent to ${sentCount} student${sentCount === 1 ? "" : "s"}.`);
    else toast.error("No messages were sent. Check phone numbers and template details.");
  }

  // Fetch enrolments + attendance when term changes
  useEffect(() => {
    if (!term?.term_id || !classData) return;

    run(async () => {
      const rows =
        await classService.getEnrolmentsWithAttendanceByClassAndTermAsync(
          classData.class_id,
          term.term_id!,
          true,
        );

      // Dedupe in case of Strict Mode double-invoke
      setStudentAndAttendanceMap(
        rows.filter(
          (r, i, self) =>
            i === self.findIndex((s) => s.studentId === r.studentId),
        ).sort(compareAttendanceStudents),
      );
    });
  }, [term?.term_id, classData?.class_id, run, classData, isAdmin]);

  useEffect(() => {
    setSelectedStudentIds(new Set());
  }, [term?.term_id, classData?.class_id]);

  const weeks =
    term && classData
      ? generateWeeks(
          term.start_date ?? "",
          term.end_date ?? "",
          classData.day_of_week,
        )
      : [];

  const gridClasses: AttendanceGridClass[] = classData ? [{
    classId: classData.class_id,
    label: `${classData.subject_name} · Grade ${classData.grade} · ${classData.day_of_week} ${classData.start_time}`,
    weeks: weeks.map((week) => ({ number: week.week, date: week.lessonDate, isCurrentWeek: week.isCurrentWeek })),
  }] : [];
  const gridStudents: (StudentAttendanceRow & AttendanceGridStudent)[] = studentAndAttendanceMap.map((student) => ({
    ...student,
    attendanceByClass: classData ? { [classData.class_id]: student.attendanceRecords } : {},
  }));

  const handleToggle = useCallback(
    async (studentId: string, week: number) => {
      if (!classData || !term?.term_id || !canEditAttendance) return;
      const student = studentAndAttendanceMap.find(
        (s) => s.studentId === studentId,
      );
      if (!student) return;
      const cell = { studentId, classId: classData.class_id, termId: term.term_id, week };
      const previous = findAttendanceRecord(student.attendanceRecords, cell);
      const newStatus = previous?.status === "present" ? "absent" : "present";

      setStudentAndAttendanceMap((prev) =>
        prev.map((s) => s.studentId !== studentId ? s : {
          ...s, attendanceRecords: withAttendanceStatus(s.attendanceRecords, cell, newStatus),
        }),
      );
      try {
        await classService.updateStudentAttendanceInClassAndTermPerWeekAsync(
          studentId, cell.classId, cell.termId, week, newStatus,
        );
      } catch (error) {
        setStudentAndAttendanceMap((prev) => prev.map((s) => s.studentId !== studentId ? s : {
          ...s, attendanceRecords: restoreAttendanceRecord(s.attendanceRecords, cell, previous),
        }));
        throw error;
      }
    },
    [canEditAttendance, classData, term, studentAndAttendanceMap],
  );

  return (
    <div>
      <LoadingBar isLoading={isPending} />
      <AttendanceGrid
        classes={gridClasses}
        students={gridStudents}
        isAdmin={isAdmin}
        readOnly={!canEditAttendance}
        selectedStudentIds={selectedStudentIds}
        onToggleStudent={(studentId, selected) => setSelectedStudentIds((previous) => {
          const next = new Set(previous);
          if (selected) next.add(studentId);
          else next.delete(studentId);
          return next;
        })}
        onToggleAll={(selected) => setSelectedStudentIds(selected ? new Set(studentAndAttendanceMap.map((student) => student.studentId)) : new Set())}
        onToggleAttendance={(studentId, _classId, week) => handleToggle(studentId, week)}
        renderStudentCell={(student) => (
          <div className="space-y-0.5">
          <Link href={`/student/${student.studentId}`} title={`${student.firstName} ${student.lastName}`} className="block truncate font-medium hover:underline">{student.firstName} {student.lastName}</Link>
          {isAdmin && <div className="flex flex-wrap gap-x-2 gap-y-0.5">
          {generalTemplates.map((template) => (
              <div key={template.id} className="inline-flex min-w-0 max-w-full items-center gap-1 text-xs">
                <span className="truncate" title={template.name}>{template.name}:</span>
                {studentHasTemplateSend(student, template.id) ? <Check className="size-4 text-green-600" aria-label="Sent" /> : <X className="size-4 text-destructive" aria-label="Not sent" />}
              </div>
            ))}</div>}
          </div>
        )}
        toolbar={isAdmin ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
          <SelectionSummary count={selectedStudentIds.size} onClear={() => setSelectedStudentIds(new Set())} />
          <AttendanceSmsDialog students={studentAndAttendanceMap} selectedIds={selectedStudentIds} templates={generalTemplates} templatesLoading={templatesLoading} templatesError={templatesError} termId={term?.term_id ?? ""} previousSends={studentSmsSends} historyLoading={smsStatusLoading} historyError={smsStatusError} onSent={(sends) => setStudentSmsSends((previous) => [...previous.filter((item) => !sends.some((send) => send.student_id === item.student_id && send.term_id === item.term_id && send.template_id === item.template_id && send.phone_number === item.phone_number)), ...sends])} />
          {smsStatusError && <span className="text-sm text-destructive" role="alert">{smsStatusError}</span>}
          </div>
        ) : null}
      />
    </div>
  );
};

export default AttendanceTable;
