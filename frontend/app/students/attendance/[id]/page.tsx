"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import { useAsync } from "@/hooks/use-async";
import { classService, termService } from "@/lib/services";
import { ClassTimeWithSubjectAndTutor, Term } from "@/lib/api/types";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import AttendanceTable from "../_components/attendance-table";
import { SelectTerm } from "@/components/_reusable-form-components/select-term";
import { LoadingBar } from "@/components/loading-bar";
import { getDefaultAttendanceTerm } from "@/utils/attendance-term";

type ClassAttendancePageProps = {
  params: Promise<{ id: string }>;
};

export default function ViewClassAttendance({ params }: ClassAttendancePageProps) {
  return (
    <Suspense fallback={<div role="status">Loading attendance...</div>}>
      <ClassAttendanceContent params={params} />
    </Suspense>
  );
}

const ClassAttendanceContent = ({ params }: ClassAttendancePageProps) => {
  const { id: classId } = use(params);

  const [classData, setClassData] = useState<ClassTimeWithSubjectAndTutor>();
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [terms, setTerms] = useState<Term[]>([]);

  const { run, isPending } = useAsync();

  // Fetch class and terms on mount
  useEffect(() => {
    let cancelled = false;
    setClassData(undefined);
    setTerms([]);
    setSelectedTermId("");
    run(async () => {
      const [selectedClass, allTerms] = await Promise.all([
        classService.getClassByIdAsync(classId),
        termService.getTermsAsync(),
      ]);
      if (cancelled) return;
      setClassData(selectedClass);
      setTerms(allTerms);
      setSelectedTermId(getDefaultAttendanceTerm(allTerms)?.term_id ?? "");
    });
    return () => { cancelled = true; };
  }, [classId, run]);

  const selectedTerm = terms.find((t) => t.term_id === selectedTermId);
  const classHeading = classData?.subject_name
    ? [
        classData.grade != null ? `Y${classData.grade}` : null,
        classData.subject_name,
        classData.day_of_week,
        `${classData.start_time.slice(0, 5)} – ${classData.end_time.slice(0, 5)}`,
        classData.location ? `(${formatValuesRemoveUnderscores(classData.location)})` : null,
      ].filter(Boolean).join(" ")
    : "Class Attendance";

  return (
    <div className="space-y-4">
      <div>
        <LoadingBar isLoading={isPending} />

        <h1 className="text-2xl font-bold text-foreground">{classHeading}</h1>
        {classData && (
          <p className="mt-1 text-sm text-gray-500 space-x-3">
            {classData.tutor && <span>{classData.tutor}</span>}
          </p>
        )}
      </div>
      {selectedTermId && (
        <SelectTerm
          value={selectedTermId}
          onChange={(termData) => {
            if (termData.term_id) setSelectedTermId(termData.term_id);
          }}
          disabled={isPending}
          inlineDateRange
        />
      )}
      {classData && !selectedTermId && <p>No terms available.</p>}

      <AttendanceTable classData={classData} term={selectedTerm} />
    </div>
  );
};
