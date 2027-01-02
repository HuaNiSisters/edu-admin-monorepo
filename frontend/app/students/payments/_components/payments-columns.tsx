"use client";

import { PaymentWithDetails } from "@/lib/api/types";
import Link from "next/link";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { formatPhoneNumber } from "@/utils/phone-utils";
import { ColumnDef } from "@tanstack/react-table";

const currencyFormatter = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const formatCurrency = (value: number) => currencyFormatter.format(value);

const formatDate = (date: string | null) => {
  if (!date) return "—";
  return dateFormatter.format(new Date(date));
};

export type PaymentListRow = PaymentWithDetails & {
  records: PaymentWithDetails[];
};

export const createPaymentColumns = (): ColumnDef<PaymentListRow>[] => [
  {
    accessorKey: "student_name",
    size: 180,
    header: "Student",
    filterFn: "equalsString",
    cell: ({ row }) => (
      <div className="space-y-1">
        {row.original.student_id ? (
          <Link
            href={`/student/${row.original.student_id}`}
            className="font-medium text-blue-600 hover:underline"
          >
            {row.original.student_name}
          </Link>
        ) : (
          <div className="font-medium text-primary">
            {row.original.student_name}
          </div>
        )}
        <div className="text-xs text-muted-foreground">
          {formatPhoneNumber(row.original.student_mobile) || "—"}
        </div>
      </div>
    ),
  },
  {
    accessorKey: "parents",
    size: 260,
    header: "Parents",
    cell: ({ row }) => (
      <div className="max-w-[260px] whitespace-pre-line text-sm leading-5">
        {row.original.parents
          ? row.original.parents
              .split("\n")
              .map((parent) => {
                const separator = parent.lastIndexOf(":");
                if (separator < 0) return parent;
                return `${parent.slice(0, separator + 1)} ${formatPhoneNumber(parent.slice(separator + 1).trim())}`;
              })
              .join("\n")
          : "—"}
      </div>
    ),
  },
  {
    accessorKey: "term_label",
    size: 110,
    header: "Term",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) =>
        filterValue.includes(payment.term_label),
      ),
  },
  {
    accessorKey: "grade",
    header: "Grade",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) =>
        filterValue.includes(String(payment.grade)),
      ),
    cell: ({ row }) => {
      const grades = [
        ...new Set(row.original.records.map((payment) => payment.grade)),
      ];
      return grades.join(", ");
    },
  },
  {
    accessorKey: "subject_name",
    size: 160,
    header: "Subject",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) =>
        filterValue.includes(payment.subject_name),
      ),
    cell: ({ row }) => row.original.subject_name || "—",
  },
  {
    accessorKey: "day_of_week",
    size: 110,
    header: "Day",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) =>
        filterValue.includes(payment.day_of_week),
      ),
    cell: ({ row }) => {
      const days = [
        ...new Set(row.original.records.map((payment) => payment.day_of_week)),
      ];
      return days.join(", ");
    },
  },
  {
    accessorKey: "location",
    header: "Location",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) => filterValue.includes(payment.location)),
  },
  {
    accessorKey: "status",
    header: "Status",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) => filterValue.includes(payment.status)),
  },
  {
    accessorKey: "amount_due",
    size: 130,
    header: "Term Fees",
    cell: ({ row }) => formatCurrency(row.original.amount_due),
  },
  {
    accessorKey: "amount_paid",
    size: 110,
    header: "Paid",
    cell: ({ row }) => formatCurrency(row.original.amount_paid),
  },
  {
    accessorKey: "payment_date",
    size: 120,
    header: "Paid At",
    cell: ({ row }) => {
      const dates = [
        ...new Set(
          row.original.records
            .map(({ payment_date }) => payment_date)
            .filter((date): date is string => Boolean(date)),
        ),
      ];
      return dates.length ? dates.map(formatDate).join(", ") : "—";
    },
  },
  {
    accessorKey: "receipt",
    size: 120,
    header: "Receipt",
    cell: ({ row }) => row.original.receipt || "—",
  },

  {
    accessorKey: "payment_type",
    size: 140,
    header: "Type",
    filterFn: (row, _columnId, filterValue: string[]) =>
      row.original.records.some((payment) =>
        filterValue.includes(payment.payment_type),
      ),
    cell: ({ row }) => {
      const types = [
        ...new Set(row.original.records.map(({ payment_type }) => payment_type)),
      ];
      return types.map(formatValuesRemoveUnderscores).join(", ");
    },
  },
  {
    accessorKey: "notes",
    size: 260,
    header: "Notes",
    cell: ({ row }) => (
      <div className="max-w-[320px] whitespace-normal">
        {row.original.notes || "—"}
      </div>
    ),
  },
];

export { formatCurrency };
