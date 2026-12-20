"use client";

import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Attendance } from "@/lib/api/types";
import type { StudentAttendanceRow } from "@/lib/api/types/class";
import AttendanceStudentDetails from "./attendance-student-details";

export type AttendanceGridWeek = {
  number: number;
  date: Date;
  isCurrentWeek: boolean;
};

export type AttendanceGridClass = {
  classId: string;
  label: string;
  displayLabel?: string;
  weeks: AttendanceGridWeek[];
};

export type AttendanceGridStudent = Pick<StudentAttendanceRow, "studentId" | "firstName" | "lastName" | "studentMobile" | "parents" | "school"> & {
  attendanceByClass: Record<string, Attendance[]>;
};

const compactCheckboxClassName = "relative size-4 [&_svg]:size-3 after:absolute after:-inset-1 [@media(pointer:coarse)]:after:-inset-2";

function formatAttendanceDate(date: Date) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

type AttendanceGridProps<T extends AttendanceGridStudent> = {
  classes: AttendanceGridClass[];
  students: T[];
  isAdmin: boolean;
  readOnly: boolean;
  selectedStudentIds: Set<string>;
  onToggleStudent: (studentId: string, selected: boolean) => void;
  onToggleAll: (selected: boolean) => void;
  onToggleAttendance: (studentId: string, classId: string, week: number) => Promise<void>;
  renderStudentCell?: (student: T) => ReactNode;
  groupByClass?: boolean;
  toolbar?: ReactNode;
};

function AttendanceGrid<T extends AttendanceGridStudent>({
  classes,
  students,
  isAdmin,
  readOnly,
  selectedStudentIds,
  onToggleStudent,
  onToggleAll,
  onToggleAttendance,
  renderStudentCell,
  groupByClass = false,
  toolbar,
}: AttendanceGridProps<T>) {
  const pendingRequests = useRef(new Set<string>());
  const [pendingKeys, setPendingKeys] = useState(new Set<string>());
  const cellKey = (studentId: string, classId: string, week: number) => [studentId, classId, week].join(":");

  async function toggleAttendance(studentId: string, classId: string, week: number) {
    const key = cellKey(studentId, classId, week);
    if (readOnly || pendingRequests.current.has(key)) return;
    pendingRequests.current.add(key);
    setPendingKeys(new Set(pendingRequests.current));
    try {
      await onToggleAttendance(studentId, classId, week);
    } catch (error) {
      const permissionError = error instanceof Error && /permission|row.level security|42501/i.test(error.message);
      toast.error(permissionError ? "You don’t have permission to edit attendance." : "Could not save attendance. Please try again.");
    } finally {
      pendingRequests.current.delete(key);
      setPendingKeys(new Set(pendingRequests.current));
    }
  }

  const allSelected = students.length > 0 && students.every((student) => selectedStudentIds.has(student.studentId));
  const weekNumbers = [...new Set(classes.flatMap((item) => item.weeks.map((week) => week.number)))].sort((a, b) => a - b);
  const weekCount = groupByClass ? weekNumbers.length : classes.reduce((count, item) => count + item.weeks.length, 0);
  const selectionColumnWidth = 40;
  const fixedWidth = (isAdmin ? selectionColumnWidth : 0) + (groupByClass ? 152 : 0);
  const stickyStudentLeft = isAdmin ? "left-10" : "left-0";

  function selectionCell(student: T, rowSpan = 1) {
    return isAdmin && (
      <TableCell rowSpan={rowSpan} className={`sticky left-0 z-10 bg-card pl-3 pr-1 py-1 ${rowSpan > 1 ? "align-top pt-2" : ""}`}>
        <Checkbox
          aria-label={`Select ${student.firstName} ${student.lastName}`}
          checked={selectedStudentIds.has(student.studentId)}
          onCheckedChange={(checked) => onToggleStudent(student.studentId, Boolean(checked))}
          className={`${compactCheckboxClassName} translate-y-0`}
        />
      </TableCell>
    );
  }

  function studentCell(student: T, rowSpan = 1) {
    return (
      <TableCell rowSpan={rowSpan} className={`sticky ${stickyStudentLeft} z-10 whitespace-normal bg-card px-2 py-1 ${rowSpan > 1 ? "align-top pt-2" : ""}`}>
        <div className="flex items-start gap-1">
          <AttendanceStudentDetails {...student} />
          <div className="min-w-0 flex-1">
            {renderStudentCell?.(student) ?? <span className="block truncate" title={`${student.firstName} ${student.lastName}`}>{student.firstName} {student.lastName}</span>}
          </div>
        </div>
      </TableCell>
    );
  }

  function attendanceCell(student: T, classItem: AttendanceGridClass, week: AttendanceGridWeek, showDate = false) {
    const record = student.attendanceByClass[classItem.classId]?.find((item) => item.week === week.number);
    const saving = pendingKeys.has(cellKey(student.studentId, classItem.classId, week.number));
    const date = formatAttendanceDate(week.date);
    return (
      <TableCell key={`${classItem.classId}-${week.number}`} className="px-1 py-1 text-center">
        <div className="flex flex-col items-center gap-1">
          <Checkbox
            checked={record?.status === "present"}
            disabled={readOnly || saving}
            aria-busy={saving || undefined}
            aria-label={`${student.firstName} ${student.lastName}, ${classItem.label}, week ${week.number}, ${date}: ${record?.status ?? "unmarked"}`}
            onCheckedChange={() => void toggleAttendance(student.studentId, classItem.classId, week.number)}
            className={compactCheckboxClassName}
          />
          {showDate && <span className="text-xs leading-tight text-muted-foreground">{date}</span>}
        </div>
      </TableCell>
    );
  }

  return (
    <div className="space-y-2">
      {toolbar}
      {readOnly && students.length > 0 && <p className="text-sm text-muted-foreground">Attendance is read-only for your account.</p>}
      <div className="overflow-hidden rounded-lg border bg-card [--attendance-student-width:192px] [--attendance-week-width:48px] max-[1000px]:[--attendance-student-width:168px] max-[1000px]:[--attendance-week-width:44px] max-sm:[--attendance-student-width:144px]">
       <Table
         className="table-fixed text-base"
         style={{ minWidth: `calc(var(--attendance-student-width) + ${fixedWidth}px + var(--attendance-week-width) * ${weekCount})` }}
       >
        <colgroup>
          {isAdmin && <col style={{ width: selectionColumnWidth }} />}
          <col style={{ width: "var(--attendance-student-width)" }} />
          {groupByClass && <col style={{ width: 152 }} />}
          {Array.from({ length: weekCount }, (_, index) => <col key={index} />)}
        </colgroup>
        <TableHeader>
          <TableRow>
            {isAdmin && (
              <TableHead scope="col" className="sticky left-0 z-20 h-9 bg-card pl-3 pr-1 py-1">
                <Checkbox
                  aria-label="Select all students"
                  checked={allSelected}
                  onCheckedChange={(checked) => onToggleAll(Boolean(checked))}
                  className={`${compactCheckboxClassName} translate-y-0`}
                />
              </TableHead>
            )}
            <TableHead scope="col" className={`sticky ${stickyStudentLeft} z-20 h-9 bg-card px-2 py-1`}>Student</TableHead>
            {groupByClass && <TableHead scope="col" className="h-9 bg-card px-2 py-1">Class</TableHead>}
            {groupByClass ? weekNumbers.map((number) => (
              <TableHead key={number} scope="col" aria-label={`Week ${number}`} className="h-9 bg-card px-1 py-1 text-center text-base">
                W{number}
              </TableHead>
            )) : classes.flatMap((classItem) => classItem.weeks.map((week) => {
              const date = formatAttendanceDate(week.date);
              return (
                <TableHead
                  key={`${classItem.classId}-${week.number}`}
                  scope="col"
                  aria-label={`${classItem.label}, Week ${week.number}, ${date}`}
                  title={`Week ${week.number} · ${date}`}
                  className={`h-9 bg-card px-1 py-1 text-center text-base leading-tight max-[1000px]:px-0.5 ${week.isCurrentWeek ? "font-bold" : ""}`}
                >
                  <div>W{week.number}</div>
                  <div className="text-xs font-normal text-muted-foreground">{date}</div>
                </TableHead>
              );
            }))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {groupByClass ? students.flatMap((student) => {
            const studentClasses = classes.filter((item) => student.attendanceByClass[item.classId] !== undefined);
            return studentClasses.map((classItem, index) => (
              <TableRow key={`${student.studentId}:${classItem.classId}`} className="group bg-card hover:bg-muted">
                {index === 0 && selectionCell(student, studentClasses.length)}
                {index === 0 && studentCell(student, studentClasses.length)}
                <TableCell title={classItem.label} className="whitespace-pre-line break-words px-2 py-1 text-base">
                  {classItem.displayLabel ?? classItem.label}
                </TableCell>
                {weekNumbers.map((number) => {
                  const week = classItem.weeks.find((item) => item.number === number);
                  return week ? attendanceCell(student, classItem, week, true) : (
                    <TableCell key={number} className="px-1 py-1 text-center text-muted-foreground">—</TableCell>
                  );
                })}
              </TableRow>
            ));
          }) : students.map((student) => (
            <TableRow key={student.studentId} className="group bg-card hover:bg-muted">
              {selectionCell(student)}
              {studentCell(student)}
              {classes.flatMap((classItem) => classItem.weeks.map((week) => attendanceCell(student, classItem, week)))}
            </TableRow>
          ))}
        </TableBody>
       </Table>
      </div>
    </div>
  );
}

export default AttendanceGrid;
