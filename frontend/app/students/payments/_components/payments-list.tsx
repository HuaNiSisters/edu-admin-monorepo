"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { VisibilityState } from "@tanstack/react-table";
import { PaymentWithDetails } from "@/lib/api/types";
import { createPaymentColumns, type PaymentListRow } from "./payments-columns";
import { DataTable } from "@/components/ui/data-table";
import { PaymentFilters } from "./use-payment-filters";

type PaymentsListProps = {
  payments: PaymentWithDetails[];
  paymentFilters: PaymentFilters;
};

const PaymentsList = ({ payments, paymentFilters }: PaymentsListProps) => {
  const router = useRouter();
  const {
    columnFilters,
    setColumnFilters,
    searchedPayments,
  } = paymentFilters;

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    grade: false,
    day_of_week: false,
    location: false,
    status: false,
  });

  const columns = useMemo(() => createPaymentColumns(), []);

  const paymentGroups = useMemo(() => {
    const groups = new Map<string, PaymentWithDetails[]>();
    for (const payment of payments) {
      const key = JSON.stringify([payment.student_id, payment.term_id]);
      groups.set(key, [...(groups.get(key) ?? []), payment]);
    }

    return [...groups.values()].map((records): PaymentListRow => {
      const firstPayment = records[0]!;
      const enrolments = new Map<string, PaymentWithDetails>();
      for (const record of records) {
        if (!enrolments.has(record.enrolment_id)) {
          enrolments.set(record.enrolment_id, record);
        }
      }
      const uniqueEnrolments = [...enrolments.values()];
      const amountDue = uniqueEnrolments.reduce(
        (total, record) => total + record.subject_price,
        0,
      );
      const amountPaid = records.reduce(
        (total, record) => total + record.amount_paid,
        0,
      );
      const subjects = [
        ...new Set(
          uniqueEnrolments
            .map(({ subject_name, grade }) =>
              subject_name ? `${subject_name} (Grade ${grade})` : "",
            )
            .filter(Boolean),
        ),
      ];
      const receipts = [
        ...new Set(records.map(({ receipt }) => receipt.trim()).filter(Boolean)),
      ];

      return {
        ...firstPayment,
        amount_due: amountDue,
        amount_paid: amountPaid,
        amount_outstanding: Math.max(0, amountDue - amountPaid),
        subject_name: subjects.join(", "),
        receipt: receipts.join(", "),
        status: (amountPaid <= 0
          ? "unpaid"
          : amountPaid >= amountDue
            ? "paid"
            : "partial") as PaymentWithDetails["status"],
        records,
      };
    });
  }, [payments]);

  const visiblePaymentGroups = useMemo(() => {
    const searchedIds = new Set(
      searchedPayments.map(({ payment_id }) => payment_id),
    );
    return paymentGroups.filter((group) =>
      group.records.some(({ payment_id }) => searchedIds.has(payment_id)),
    );
  }, [paymentGroups, searchedPayments]);

  return (
    <div className="space-y-3">
      <DataTable
        columns={columns}
        data={visiblePaymentGroups}
        onRowClick={(row) => {
          if (row.student_id) router.push(`/student/${row.student_id}`);
        }}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
      />
    </div>
  );
};

export default PaymentsList;
