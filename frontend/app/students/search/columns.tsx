"use client";

import { SearchStudentsResponse } from "@/lib/api/types/person/student";
import { ColumnDef } from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { formatPhoneNumber } from "@/utils/phone-utils";
import AddPaymentButton from "@/app/student/_components/add-payment-button";

type StudentRow = SearchStudentsResponse[number];

export const getColumns = (
  onPaymentSaved: () => void,
): ColumnDef<StudentRow>[] => [
  {
    id: "name",
    accessorFn: (student) => `${student.first_name} ${student.last_name}`,
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          className="text-base"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Student Details
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => (
      <div className="flex w-64 max-w-64 flex-col gap-1 pl-4">
        <span className="truncate" title={`${row.original.first_name} ${row.original.last_name}`}>
          {row.original.first_name} {row.original.last_name}
        </span>
        <div className="flex min-w-0 flex-col text-xs">
          <span className="truncate">Gender: {row.original.gender ?? "N/A"}</span>
          <span className="truncate">Grade at school: {row.original.grade_at_school}</span>
          <span className="truncate" title={`School: ${row.original.school}`}>
            School: {row.original.school}
          </span>
          <span className="truncate" title={`Email: ${row.original.email ?? "N/A"}`}>
            Email: {row.original.email ?? "N/A"}
          </span>
        </div>
        <div>
          <Badge
            className={
              row.original.status === "active" ? "default" : "secondary"
            }
          >
            {row.original.status === "active" ? "Active" : "Inactive"}
          </Badge>
          {row.original.is_on_trial && (
            <Badge variant="secondary" className="ml-1">
              5-week trial
            </Badge>
          )}
        </div>
      </div>
    ),
    size: 256,
  },
  {
    accessorKey: "contacts",
    header: () => <div className="pr-3">Contacts</div>,
    cell: ({ row }) => {
      const { student_mobile, parents } = row.original;
      return (
        <div className="flex flex-col justify-end gap-1">
          <div>Student: {formatPhoneNumber(student_mobile)}</div>
          {parents.map((parent) => (
            <div key={parent.parent_id}>
              {`${parent.first_name}: ${formatPhoneNumber(parent.parent_mobile)}`}
            </div>
          ))}
        </div>
      );
    },
    size: 300,
  },
  {
    accessorKey: "recent_enrolments",
    header: "Recent Enrolment",
    cell: ({ row }) => {
      const { recent_term, recent_enrolments } = row.original;

      if (
        !recent_term ||
        !recent_enrolments ||
        recent_enrolments.length === 0
      ) {
        return (
          <span className="text-sm text-foreground">No enrolments</span>
        );
      }

      return (
        <div className="w-max min-w-[360px] overflow-hidden rounded-md border border-border bg-card text-card-foreground">
          <div className="flex items-center justify-between gap-2 bg-muted px-2 py-1 text-sm font-semibold text-foreground">
            <span>Term {recent_term.name} {recent_term.year}</span>
            <div onClick={(event) => event.stopPropagation()}>
              <AddPaymentButton
                term={recent_term}
                enrolments={recent_enrolments}
                onSaved={onPaymentSaved}
                size="sm"
                className="h-7 gap-1 rounded-full border border-border bg-card px-2 text-xs text-foreground hover:bg-secondary"
                label="Add"
              />
            </div>
          </div>
          <div className="grid grid-cols-[1fr_auto] border-t border-border text-xs font-medium text-foreground">
            <div className="px-2 py-1">Enrolment details</div>
            <div className="px-2 py-1">Payment</div>
          </div>
          {recent_enrolments.map((enr) => (
            <div
              key={enr.enrolment_id}
              className="grid grid-cols-[1fr_auto] border-t border-border text-xs"
            >
              <div className="whitespace-nowrap px-2 py-1.5">
                <div>
                  <span className="font-medium">
                    Y{enr.ClassTime.SubjectOffering.grade} {enr.ClassTime.SubjectOffering.subject_name}
                  </span>
                  {" "}
                  <span>{enr.ClassTime.day_of_week} {enr.ClassTime.start_time}</span>
                </div>
                <div>
                  {formatValuesRemoveUnderscores(
                    enr.ClassTime.SubjectOffering.location,
                  )}
                </div>
                <div>
                  Start Date:{" "}
                  {new Date(enr.enrolment_date).toLocaleDateString()}
                </div>
              </div>
              <div className="px-2 py-1.5">
                {enr.latest_payment ? (
                  <>
                    <div className="whitespace-nowrap font-semibold">
                      ${enr.latest_payment.amount_paid} paid
                      {enr.latest_payment.payment_date
                        ? ` at ${new Date(enr.latest_payment.payment_date).toLocaleDateString()}`
                        : ""}
                    </div>
                    {enr.latest_payment.notes && (
                      <div className="text-[11px] text-foreground">
                        {enr.latest_payment.notes}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="whitespace-nowrap text-foreground">
                    No payment
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    },
  },
];
