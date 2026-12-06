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

  return (
    <div className="space-y-2">
      {toolbar}
      <div className="overflow-x-auto rounded-md border bg-primary-foreground p-2">
       <Table>
        <TableHeader>
          <TableRow>
            {isAdmin && (
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select all students"
                  checked={allSelected}
                  onCheckedChange={(checked) => onToggleAll(Boolean(checked))}
                />
              </TableHead>
            )}
            <TableHead className="min-w-[180px]">Student</TableHead>
            {renderClassCell && <TableHead className="min-w-[220px]">Class</TableHead>}
            {classes.flatMap((classItem) => classItem.weeks.map((week) => (
              <TableHead key={`${classItem.classId}-${week.number}`} className={`min-w-[82px] text-center ${week.isCurrentWeek ? "font-bold" : ""}`}>
                <div>Week {week.number}</div>
                <div className="text-xs text-muted-foreground">
                  {week.date.toLocaleDateString("en-AU", { day: "2-digit", month: "short" })}
                </div>
              </TableHead>
            )))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((student) => (
            <TableRow key={student.studentId}>
              {isAdmin && (
                <TableCell>
                  <Checkbox
                    aria-label={`Select ${student.firstName} ${student.lastName}`}
                    checked={selectedStudentIds.has(student.studentId)}
                    onCheckedChange={(checked) => onToggleStudent(student.studentId, Boolean(checked))}
                  />
                </TableCell>
              )}
              <TableCell className="py-3">{renderStudentCell?.(student) ?? `${student.firstName} ${student.lastName}`}</TableCell>
              {renderClassCell && <TableCell className="whitespace-pre-line">{renderClassCell(student)}</TableCell>}
              {classes.flatMap((classItem) => classItem.weeks.map((week) => {
                const record = student.attendanceByClass[classItem.classId]?.find((item) => item.week === week.number);
                return (
                  <TableCell key={`${classItem.classId}-${week.number}`} className="text-center">
                    <Checkbox
                      checked={record?.status === "present"}
                      aria-label={`${student.firstName} ${student.lastName}, ${classItem.label}, week ${week.number}: ${record?.status ?? "unmarked"}`}
                      onCheckedChange={() => onToggleAttendance(student.studentId, classItem.classId, week.number)}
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
