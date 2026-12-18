"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import EnrolInClass from "@/components/_reusable-form-components/enrol-in-class";
import {
  Attendance,
  EnrolmentWithClassAndTerm,
  PaymentWithDetails,
  Term,
} from "@/lib/api/types";
import { classService, enrolmentService, paymentService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDownIcon } from "lucide-react";
import TermPaymentsTable from "./term-payments-table";

interface EnrolledClassesProps {
  studentId: string;
  onStudentDataChanged: () => void;
}

export default function EnrolledClasses({
  studentId,
  onStudentDataChanged,
}: EnrolledClassesProps) {
  const [isEnrolDialogOpen, setIsEnrolDialogOpen] = useState(false);
  const [collapsedTermIds, setCollapsedTermIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [enrolments, setEnrolments] = useState<EnrolmentWithClassAndTerm[]>([]);
  const [payments, setPayments] = useState<PaymentWithDetails[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<Attendance[]>([]);

  const { run, isPending } = useAsync();

  const fetchEnrolments = useCallback(async () => {
    const [fetchedEnrolments, fetchedPayments] = await Promise.all([
      enrolmentService.getEnrolmentsByStudentIdAsync(studentId),
      paymentService.getPaymentsByStudentIdAsync(studentId),
    ]);
    console.log({ fetchedEnrolments });
    setEnrolments(fetchedEnrolments);
    setPayments(fetchedPayments);

    // Each enrolment is a unique (student, class, term) combo, so fetch
    // attendance per enrolment and flatten the results.
    const attendanceByEnrolment = await Promise.all(
      fetchedEnrolments.map((enrolment) =>
        classService.getAttendanceByStudentAndClassAndTermAsync(
          studentId,
          enrolment.class_id,
          enrolment.term_id,
        ),
      ),
    );
    setAttendanceRecords(attendanceByEnrolment.flat());
  }, [studentId]);

  useEffect(() => {
    fetchEnrolments();
  }, [fetchEnrolments]);

  const getTermsWhereEnrolled = (enrolments: EnrolmentWithClassAndTerm[]) => {
    const uniqueTermsMap: Record<string, Term> = {};
    enrolments.forEach((enrolment) => {
      const term = enrolment.Term;
      if (!uniqueTermsMap[term.term_id]) {
        uniqueTermsMap[term.term_id] = term;
      }
    });
    return Object.values(uniqueTermsMap).sort(
      (a, b) =>
        new Date(b.start_date).getTime() - new Date(a.start_date).getTime(),
    );
  };

  const getEnrolmentsForTerm = (
    enrolments: EnrolmentWithClassAndTerm[],
    termId: string,
  ) => {
    return enrolments.filter((enrolment) => enrolment.Term.term_id === termId);
  };

  const getPaymentsForTerm = (termId: string) => {
    return payments.filter((payment) => payment.term_id === termId);
  };

  const getAttendanceForTerm = (
    termEnrolments: EnrolmentWithClassAndTerm[],
    termId: string,
  ) => {
    const classIds = new Set(
      termEnrolments.map((enrolment) => enrolment.class_id),
    );
    return attendanceRecords.filter(
      (attendance) =>
        attendance.student_id === studentId &&
        attendance.term_id === termId &&
        classIds.has(attendance.class_id),
    );
  };

  return (
    <div>
      <div className="py-4">
        <div className="flex justify-between">
          <span className="text-xl font-bold">Enrolments</span>
          <EnrolInClass
            studentId={studentId}
            isOpen={isEnrolDialogOpen}
            onOpen={() => setIsEnrolDialogOpen(true)}
            onClose={() => setIsEnrolDialogOpen(false)}
            afterSubmit={({ termId }) => {
              setIsEnrolDialogOpen(false);
              setCollapsedTermIds((current) => {
                if (!current.has(termId)) return current;
                const updated = new Set(current);
                updated.delete(termId);
                return updated;
              });
              run(fetchEnrolments);
            }}
          />
        </div>
      </div>

      {isPending && <div>Loading enrolments...</div>}
      {!isPending && enrolments.length === 0 && <div>No enrolments found.</div>}
      {getTermsWhereEnrolled(enrolments).length > 0 && (
        <div className="mb-4">
          {getTermsWhereEnrolled(enrolments).map((term) => {
            const termEnrolments = getEnrolmentsForTerm(
              enrolments,
              term.term_id,
            );

            return (
              <div key={term.term_id} className="mb-2">
                <Collapsible
                  className="rounded-md data-[state=open]:bg-muted"
                  open={!collapsedTermIds.has(term.term_id)}
                  onOpenChange={(open) => {
                    setCollapsedTermIds((current) => {
                      const updated = new Set(current);
                      if (open) updated.delete(term.term_id);
                      else updated.add(term.term_id);
                      return updated;
                    });
                  }}
                >
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className="group w-full text-md bg-muted"
                    >
                      {term.year} Term {term.name}
                      <ChevronDownIcon className="ml-auto group-data-[state=open]:rotate-180" />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="flex flex-col p-1">
                    <div className="rounded-md border p-4 bg-primary-foreground">
                      <TermPaymentsTable
                        studentId={studentId}
                        term={term}
                        enrolments={termEnrolments}
                        payments={getPaymentsForTerm(term.term_id)}
                        attendanceRecords={getAttendanceForTerm(
                          termEnrolments,
                          term.term_id,
                        )}
                        onChange={() => {
                          run(fetchEnrolments);
                          onStudentDataChanged();
                        }}
                      />
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
