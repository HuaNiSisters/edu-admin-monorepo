"use client";

import type { ReactNode } from "react";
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

export type AttendanceGridWeek = {
  number: number;
  date: Date;
  isCurrentWeek: boolean;
};

export type AttendanceGridClass = {
  classId: string;
  label: string;
  weeks: AttendanceGridWeek[];
};

export type AttendanceGridStudent = {
  studentId: string;
  firstName: string;
  lastName: string;
  attendanceByClass: Record<string, Attendance[]>;
};

const compactCheckboxClassName = "relative size-4 [&_svg]:size-3 after:absolute after:-inset-1 [@media(pointer:coarse)]:after:-inset-2";

type AttendanceGridProps<T extends AttendanceGridStudent> = {
  classes: AttendanceGridClass[];
  students: T[];
  isAdmin: boolean;
  selectedStudentIds: Set<string>;
  onToggleStudent: (studentId: string, selected: boolean) => void;
  onToggleAll: (selected: boolean) => void;
  onToggleAttendance: (studentId: string, classId: string, week: number) => void;
  renderStudentCell?: (student: T) => ReactNode;
  renderClassCell?: (student: T) => ReactNode;
  toolbar?: ReactNode;
};

function AttendanceGrid<T extends AttendanceGridStudent>({
  classes,
  students,
  isAdmin,
  selectedStudentIds,
  onToggleStudent,
  onToggleAll,
  onToggleAttendance,
  renderStudentCell,
  renderClassCell,
  toolbar,
}: AttendanceGridProps<T>) {
  const allSelected = students.length > 0 && students.every((student) => selectedStudentIds.has(student.studentId));
  const weekCount = classes.reduce((count, item) => count + item.weeks.length, 0);
  const fixedWidth = (isAdmin ? 32 : 0) + (renderClassCell ? 136 : 0);
  const stickyStudentLeft = isAdmin ? "left-8" : "left-0";

  return (
    <div className="space-y-2">
      {toolbar}
      <div className="rounded-md border bg-background [--attendance-student-width:152px] [--attendance-week-width:44px] max-[1000px]:[--attendance-student-width:128px] max-[1000px]:[--attendance-week-width:40px] max-sm:[--attendance-student-width:112px]">
       <Table
         className="table-fixed text-sm"
         style={{ minWidth: `calc(var(--attendance-student-width) + ${fixedWidth}px + var(--attendance-week-width) * ${weekCount})` }}
       >
        <colgroup>
          {isAdmin && <col style={{ width: 32 }} />}
          <col style={{ width: "var(--attendance-student-width)" }} />
          {renderClassCell && <col style={{ width: 136 }} />}
          {Array.from({ length: weekCount }, (_, index) => <col key={index} />)}
        </colgroup>
        <TableHeader>
          <TableRow>
            {isAdmin && (
              <TableHead scope="col" className="sticky left-0 z-20 h-9 px-1 py-1">
                <Checkbox
                  aria-label="Select all students"
                  checked={allSelected}
                  onCheckedChange={(checked) => onToggleAll(Boolean(checked))}
                  className={`${compactCheckboxClassName} translate-y-0`}
                />
              </TableHead>
            )}
            <TableHead scope="col" className={`sticky ${stickyStudentLeft} z-20 h-9 px-2 py-1`}>Student</TableHead>
            {renderClassCell && <TableHead scope="col" className="h-9 px-2 py-1">Class</TableHead>}
            {classes.flatMap((classItem) => classItem.weeks.map((week) => {
              const date = week.date.toLocaleDateString("en-AU", { day: "2-digit", month: "short" });
              return (
                <TableHead
                  key={`${classItem.classId}-${week.number}`}
                  scope="col"
                  aria-label={`${classItem.label}, Week ${week.number}, ${date}`}
                  title={`Week ${week.number} · ${date}`}
                  className={`h-9 px-1 py-1 text-center text-xs leading-tight max-[1000px]:px-0.5 ${week.isCurrentWeek ? "font-bold" : ""}`}
                >
                  <div>W{week.number}</div>
                  <div className="text-[11px] font-normal text-muted-foreground">{date.replace("Sept", "Sep")}</div>
                </TableHead>
              );
            }))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((student) => (
            <TableRow key={student.studentId} className="group bg-background hover:bg-muted">
              {isAdmin && (
                <TableCell className="sticky left-0 z-10 bg-background px-1 py-1 group-hover:bg-muted">
                  <Checkbox
                    aria-label={`Select ${student.firstName} ${student.lastName}`}
                    checked={selectedStudentIds.has(student.studentId)}
                    onCheckedChange={(checked) => onToggleStudent(student.studentId, Boolean(checked))}
                    className={`${compactCheckboxClassName} translate-y-0`}
                  />
                </TableCell>
              )}
              <TableCell className={`sticky ${stickyStudentLeft} z-10 whitespace-normal bg-background px-2 py-1 group-hover:bg-muted`}>
                {renderStudentCell?.(student) ?? <span className="block truncate" title={`${student.firstName} ${student.lastName}`}>{student.firstName} {student.lastName}</span>}
              </TableCell>
              {renderClassCell && <TableCell className="whitespace-pre-line break-words px-2 py-1 text-xs">{renderClassCell(student)}</TableCell>}
              {classes.flatMap((classItem) => classItem.weeks.map((week) => {
                const record = student.attendanceByClass[classItem.classId]?.find((item) => item.week === week.number);
                return (
                  <TableCell key={`${classItem.classId}-${week.number}`} className="px-1 py-1 text-center">
                    <Checkbox
                      checked={record?.status === "present"}
                      aria-label={`${student.firstName} ${student.lastName}, ${classItem.label}, week ${week.number}: ${record?.status ?? "unmarked"}`}
                      onCheckedChange={() => onToggleAttendance(student.studentId, classItem.classId, week.number)}
                      className={compactCheckboxClassName}
                    />
                  </TableCell>
                );
              }))}
            </TableRow>
          ))}
        </TableBody>
       </Table>
      </div>
    </div>
  );
}

export default AttendanceGrid;
