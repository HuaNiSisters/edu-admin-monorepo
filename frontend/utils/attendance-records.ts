import type { Attendance } from "@/lib/api/types";

export type AttendanceCell = {
  studentId: string;
  classId: string;
  termId: string;
  week: number;
};

function matchesCell(record: Attendance, cell: AttendanceCell): boolean {
  return record.student_id === cell.studentId && record.class_id === cell.classId &&
    record.term_id === cell.termId && record.week === cell.week;
}

export function findAttendanceRecord(records: Attendance[], cell: AttendanceCell): Attendance | undefined {
  return records.find((record) => matchesCell(record, cell));
}

export function withAttendanceStatus(records: Attendance[], cell: AttendanceCell, status: Attendance["status"]): Attendance[] {
  if (findAttendanceRecord(records, cell)) {
    return records.map((record) => matchesCell(record, cell) ? { ...record, status } : record);
  }
  return [...records, {
    attendance_id: "", student_id: cell.studentId, class_id: cell.classId,
    term_id: cell.termId, week: cell.week, status, notes: null,
  }];
}

export function restoreAttendanceRecord(records: Attendance[], cell: AttendanceCell, previous: Attendance | undefined): Attendance[] {
  return previous
    ? records.map((record) => matchesCell(record, cell) ? previous : record)
    : records.filter((record) => !matchesCell(record, cell));
}
