"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Attendance, ClassTimeWithSubjectAndTutor, Term } from "@/lib/api/types";
import { classService, smsService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";
import { useAuth } from "@/hooks/use-auth";
import { LoadingBar } from "@/components/loading-bar";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { formatPhoneNumber, toSmsPhoneNumber } from "@/utils/phone-utils";
import type { SMSTemplateSummary, StudentSmsSend } from "@/lib/api/types/sms";
import { toast } from "sonner";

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
  studentMobile: string;
  parents: { firstName: string; lastName: string; mobile: string }[];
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
  const { isUserAdmin } = useAuth();
  const isAdmin = isUserAdmin();
  const [results, setResults] = useState<Result[]>([]);
  const [templates, setTemplates] = useState<SMSTemplateSummary[]>([]);
  const [studentSmsSends, setStudentSmsSends] = useState<StudentSmsSend[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [sending, setSending] = useState(false);
  const [smsStatusError, setSmsStatusError] = useState("");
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
    if (!isAdmin) return;
    let cancelled = false;
    smsService.getSMSTemplatesAsync().then((items) => {
      if (!cancelled) setTemplates(items.filter((item) => item.category === "general"));
    }).catch(() => {
      if (!cancelled) toast.error("Unable to load general SMS templates.");
    });
    return () => { cancelled = true; };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !term) {
      setStudentSmsSends([]);
      setSmsStatusError("");
      setSmsStatusLoading(false);
      return;
    }
    let cancelled = false;
    setSmsStatusError("");
    smsService.getStudentSmsSendsAsync(term.term_id).then((sends) => {
      if (!cancelled) setStudentSmsSends(sends);
    }).catch(() => {
      if (!cancelled) setSmsStatusError("Sent-message history is unavailable. Apply the pending student SMS migration to restore message statuses.");
    });
    return () => { cancelled = true; };
  }, [isAdmin, term]);

  useEffect(() => {
    if (!term) return;
    run(async () => {
      const grouped = await Promise.all(matchingClasses.map(async (classData) => {
        const students = await classService.getEnrolmentsWithAttendanceByClassAndTermAsync(classData.class_id, term.term_id, isAdmin);
        return students.map((student) => ({
          studentId: student.studentId,
          firstName: student.firstName,
          lastName: student.lastName,
          classData,
          attendanceRecords: student.attendanceRecords,
          studentMobile: student.studentMobile,
          parents: student.parents,
        }));
      }));
      setResults(grouped.flat().sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)));
    });
  }, [isAdmin, matchingClasses, run, term]);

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

  const uniqueStudents = useMemo(() => Array.from(new Map(results.map((row) => [row.studentId, row])).values()), [results]);
  const selectedCount = uniqueStudents.filter((student) => selectedStudentIds.has(student.studentId)).length;
  const toggleSelected = (studentId: string, selected: boolean) => setSelectedStudentIds((previous) => {
    const next = new Set(previous);
    if (selected) next.add(studentId);
    else next.delete(studentId);
    return next;
  });
  const allSelected = uniqueStudents.length > 0 && uniqueStudents.every((student) => selectedStudentIds.has(student.studentId));
  const studentHasTemplateSend = (row: Result, templateId: string) => {
    const phone = toSmsPhoneNumber(row.parents[0]?.mobile || row.studentMobile);
    return Boolean(phone && studentSmsSends.some((send) => send.student_id === row.studentId && send.term_id === filters.termId && send.template_id === templateId && toSmsPhoneNumber(send.phone_number) === phone));
  };

  const sendToSelected = async () => {
    const template = templates.find((item) => item.id === selectedTemplateId);
    const selected = uniqueStudents.filter((student) => selectedStudentIds.has(student.studentId));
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
          { studentId: student.studentId, termId: filters.termId },
        );
        sentCount += 1;
        setStudentSmsSends((previous) => [
          ...previous.filter((send) => !(send.student_id === student.studentId && send.term_id === filters.termId && send.template_id === template.id && send.phone_number === phone)),
          { student_id: student.studentId, term_id: filters.termId, template_id: template.id, phone_number: phone, sent_at: new Date().toISOString() },
        ]);
      } catch {
        // Continue sending to the remaining selected students.
      }
    }
    setSending(false);
    if (sentCount) toast.success(`Message sent to ${sentCount} student${sentCount === 1 ? "" : "s"}.`);
    else toast.error("No messages were sent. Check the selected students' phone numbers and template details.");
  };

  return (
    <section className="space-y-2">
      <LoadingBar isLoading={isPending} />
      {matchingClasses.length === 0 ? (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">No classes match the selected filters.</p>
      ) : results.length === 0 && !isPending ? (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">No students are enrolled in the matching classes for Term {term?.name} {term?.year}.</p>
      ) : (
        <div className="space-y-2 overflow-x-auto rounded-md border bg-primary-foreground p-2">
          {isAdmin && <div className="flex flex-wrap items-center gap-2 px-1">
            <span className="text-sm text-muted-foreground">{selectedCount} selected</span>
            <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
              <SelectTrigger className="w-[220px]"><SelectValue placeholder="Choose general message" /></SelectTrigger>
              <SelectContent>{templates.map((template) => <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="sm" disabled={!selectedCount || !selectedTemplateId || sending || Boolean(smsStatusError)} onClick={() => void sendToSelected()}>
              {sending ? "Sending…" : "Send to selected"}
            </Button>
            {smsStatusError && <span className="text-sm text-destructive" role="alert">{smsStatusError}</span>}
          </div>}
          <Table>
            <TableHeader><TableRow>
              {isAdmin && <TableHead className="w-10"><Checkbox aria-label="Select all students" checked={allSelected} onCheckedChange={(checked) => setSelectedStudentIds(checked ? new Set(uniqueStudents.map((student) => student.studentId)) : new Set())} /></TableHead>}
              <TableHead className="min-w-[180px]">Student</TableHead>
              {isAdmin && <TableHead className="min-w-[250px]">General message</TableHead>}
              <TableHead className="min-w-[260px]">Class</TableHead>
              {Array.from({ length: Math.max(0, ...Array.from(weeksByClass.values(), (weeks) => weeks.length)) }, (_, index) => <TableHead key={index} className="text-center">Week {index + 1}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{results.map((row) => {
              const weeks = weeksByClass.get(row.classData.class_id) ?? [];
              return <TableRow key={`${row.studentId}-${row.classData.class_id}`}>
                {isAdmin && <TableCell><Checkbox aria-label={`Select ${row.firstName} ${row.lastName}`} checked={selectedStudentIds.has(row.studentId)} onCheckedChange={(checked) => toggleSelected(row.studentId, Boolean(checked))} /></TableCell>}
                <TableCell><Link href={`/student/${row.studentId}`} className="hover:underline">{row.firstName} {row.lastName}</Link></TableCell>
                {isAdmin && <TableCell><div className="space-y-1">{templates.map((template) => {
                  const sent = studentHasTemplateSend(row, template.id);
                  return <div key={template.id} className="flex items-center gap-2 text-sm"><span>{template.name}:</span>{sent ? <Check className="size-4 text-green-600" aria-label="Sent" /> : <X className="size-4 text-destructive" aria-label="Not sent" />}</div>;
                })}{!templates.length && <span className="text-sm text-muted-foreground">No general templates</span>}</div></TableCell>}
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
