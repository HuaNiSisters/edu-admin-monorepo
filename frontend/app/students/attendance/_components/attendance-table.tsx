"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { SMSTemplateSummary } from "@/lib/api/types/sms";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPhoneNumber, toSmsPhoneNumber } from "@/utils/phone-utils";
import { toast } from "sonner";

export type AttendanceStatus = "present" | "absent" | null;

type StudentAttendanceRow = {
  studentId: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  studentMobile: string;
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
  const { isUserAdmin } = useAuth();
  const isAdmin = isUserAdmin();
  const [generalTemplates, setGeneralTemplates] = useState<SMSTemplateSummary[]>([]);
  const [selectedTemplateByStudent, setSelectedTemplateByStudent] = useState<Record<string, string>>({});
  const [sendingForStudent, setSendingForStudent] = useState<string | null>(null);
  const [studentAndAttendanceMap, setStudentAndAttendanceMap] = useState<
    StudentAttendanceRow[]
  >([]);

  useEffect(() => {
    if (!isAdmin) {
      setGeneralTemplates([]);
      return;
    }
    let cancelled = false;
    smsService.getSMSTemplatesAsync().then((templates) => {
      if (!cancelled) setGeneralTemplates(templates.filter((template) => template.category === "general"));
    }).catch(() => {
      if (!cancelled) toast.error("Unable to load general SMS templates.");
    });
    return () => { cancelled = true; };
  }, [isAdmin]);

  const templateById = useMemo(
    () => new Map(generalTemplates.map((template) => [template.id, template])),
    [generalTemplates],
  );

  async function sendGeneralMessage(student: StudentAttendanceRow) {
    const templateId = selectedTemplateByStudent[student.studentId];
    const template = templateById.get(templateId);
    const parent = student.parents[0];
    const phone = toSmsPhoneNumber(parent?.mobile || student.studentMobile);
    if (!template || !phone) {
      toast.error("This student has no valid phone number for SMS.");
      return;
    }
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
    const missing = template.variables.filter((variable) => !values[variable]?.trim());
    if (missing.length) {
      toast.error(`Missing template details: ${missing.join(", ")}`);
      return;
    }
    setSendingForStudent(student.studentId);
    try {
      await smsService.sendSMSTemplateAsync(
        template.id,
        phone,
        Object.fromEntries(template.variables.map((variable) => [variable, values[variable]])),
      );
      toast.success(`Message sent to ${parent ? `${parent.firstName} ${parent.lastName}`.trim() : fullName}.`);
    } catch {
      toast.error("Unable to send SMS.");
    } finally {
      setSendingForStudent(null);
    }
  }

  // Fetch enrolments + attendance when term changes
  useEffect(() => {
    if (!term?.term_id || !classData) return;

    run(async () => {
      const rows =
        await classService.getEnrolmentsWithAttendanceByClassAndTermAsync(
          classData.class_id,
          term.term_id!,
          isAdmin,
        );

      // Dedupe in case of Strict Mode double-invoke
      setStudentAndAttendanceMap(
        rows.filter(
          (r, i, self) =>
            i === self.findIndex((s) => s.studentId === r.studentId),
        ),
      );
    });
  }, [term?.term_id, classData?.class_id, run, classData, isAdmin]);

  const weeks =
    term && classData
      ? generateWeeks(
          term.start_date ?? "",
          term.end_date ?? "",
          classData.day_of_week,
        )
      : [];

  const handleToggle = useCallback(
    async (studentId: string, week: number) => {
      if (!classData || !term) return;

      // Capture BEFORE state changes
      const student = studentAndAttendanceMap.find(
        (s) => s.studentId === studentId,
      );
      const record = student?.attendanceRecords.find(
        (r) => Number(r.week) === Number(week),
      );

      const newStatus: AttendanceStatus =
        record?.status === "present" ? "absent" : "present";

      // Now optimistically update
      setStudentAndAttendanceMap((prev) =>
        prev.map((s) => {
          if (s.studentId !== studentId) return s;
          return {
            ...s,
            attendanceRecords: s.attendanceRecords.map((r) =>
              r.week === week ? { ...r, status: newStatus } : r,
            ),
          };
        }),
      );

      // Use the captured newStatus
      await classService.updateStudentAttendanceInClassAndTermPerWeekAsync(
        studentId,
        classData.class_id,
        term?.term_id || "",
        week,
        newStatus,
      );
    },
    [classData, term, studentAndAttendanceMap],
  );

  return (
    <div className="rounded-md border p-2 bg-primary-foreground">
      <LoadingBar isLoading={isPending} />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[100px]">Student</TableHead>
            {isAdmin && <TableHead className="min-w-[260px]">General message</TableHead>}
            {weeks.map((w) => (
              <TableHead
                key={w.week}
                className={`text-center ${w.isCurrentWeek ? "font-bold" : ""}`}
              >
                <div>Week {w.week}</div>
                <div className="text-xs text-gray-500">
                  {w.lessonDate.toLocaleDateString("en-AU", {
                    day: "2-digit",
                    month: "short",
                  })}
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {studentAndAttendanceMap.map((student) => (
            <TableRow key={student.studentId}>
              {/* Student column */}
              <TableCell className="py-3">
                <Link href={`/student/${student.studentId}`}>
                  {student.firstName} {student.lastName}
                </Link>
              </TableCell>

              {isAdmin && (
                <TableCell>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Select
                        value={selectedTemplateByStudent[student.studentId] ?? ""}
                        onValueChange={(value) => setSelectedTemplateByStudent((current) => ({ ...current, [student.studentId]: value }))}
                      >
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Choose template" />
                        </SelectTrigger>
                        <SelectContent>
                          {generalTemplates.map((template) => (
                            <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        disabled={!selectedTemplateByStudent[student.studentId] || sendingForStudent === student.studentId || !toSmsPhoneNumber(student.parents[0]?.mobile || student.studentMobile)}
                        onClick={() => void sendGeneralMessage(student)}
                      >
                        {sendingForStudent === student.studentId ? "Sending…" : "Send"}
                      </Button>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      To {student.parents[0] ? `${student.parents[0].firstName} ${student.parents[0].lastName}`.trim() : `${student.firstName} ${student.lastName}`} · {formatPhoneNumber(student.parents[0]?.mobile || student.studentMobile) || "No mobile"}
                    </div>
                  </div>
                </TableCell>
              )}

              {/* Week columns */}
              {weeks.map((w) => {
                const record = student.attendanceRecords.find(
                  (a) => a.week === w.week,
                );

                return (
                  <TableCell key={w.week} className={`text-center`}>
                    <Checkbox
                      checked={record?.status === "present"}
                      onCheckedChange={() => {
                        handleToggle(student.studentId, w.week);
                      }}
                    />
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default AttendanceTable;
