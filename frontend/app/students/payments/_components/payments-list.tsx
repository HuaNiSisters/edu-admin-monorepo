"use client";

import { useMemo, useState } from "react";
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
  const {
    columnFilters,
    setColumnFilters,
    searchedPayments,
    filteredPayments,
  } = paymentFilters;

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    grade: false,
    day_of_week: false,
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

  const paymentTypeOptions = useMemo(
    () => [...new Set(payments.map((payment) => payment.payment_type))].sort(),
    [payments],
  );

  const paymentSummary = useMemo(() => {
    const rows = paymentTypeOptions.map((paymentType) => {
      const matchingPayments = filteredPayments.filter(
        (payment) => payment.payment_type === paymentType,
      );

      return {
        paymentType,
        quantity: matchingPayments.length,
        amount: matchingPayments.reduce(
          (total, payment) => total + payment.amount_paid,
          0,
        ),
      };
    });

    return [
      ...rows,
      {
        paymentType: "Total",
        quantity: filteredPayments.length,
        amount: filteredPayments.reduce(
          (total, payment) => total + payment.amount_paid,
          0,
        ),
      },
    ];
  }, [paymentTypeOptions, filteredPayments]);

  return (
    <div className="space-y-3">
      <DataTable
        columns={columns}
        data={visiblePaymentGroups}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
      />
    </div>
  );
};

export default PaymentsList;
