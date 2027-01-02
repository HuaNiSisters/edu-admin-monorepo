"use client";

import { useMemo, useRef, useState } from "react";
import { Edit, FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import ReusableTable, {
  ReusableTableColumn,
} from "@/components/_reusable/reusable-table";
import { ReusableDialog } from "@/components/_reusable/reuseable-dialog";
import {
  Attendance,
  EnrolmentWithClassAndTerm,
  PaymentWithDetails,
  Term,
} from "@/lib/api/types";
import { enrolmentService, paymentService } from "@/lib/services";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import PaymentDialog from "./payment-dialog";
import { formatDate } from "@/utils/date-utils";
import { formatCurrency } from "@/utils/currency-utils";
import { getTermFeeInCents } from "@/utils/term-fees";
import { BIOLOGY_TEXTBOOK_FEE_CENTS, getTextbookFeeEnrolmentId } from "@/utils/textbook-fees";
import EmailInvoiceDialog from "./email-invoice-dialog";
import StudentAttendanceGrid from "./student-attendance-grid";
import AddPaymentButton from "./add-payment-button";
import {
  EnrolmentSubjectsTable,
  EnrolmentSubjectRow,
} from "@/components/_reusable/enrolment-subjects-table";

type TermPaymentsTableProps = {
  studentId: string;
  term: Term;
  enrolments: EnrolmentWithClassAndTerm[];
  payments: PaymentWithDetails[];
  attendanceRecords: Attendance[];
  onChange: () => void;
};

type PaymentDisplayGroup = {
  payment: PaymentWithDetails;
  records: PaymentWithDetails[];
};

const truncatePaymentText = (text: string) => {
  const characters = Array.from(text);
  return characters.length > 10 ? `${characters.slice(0, 10).join("")}…` : text;
};

function groupPaymentRecords(
  payments: PaymentWithDetails[],
): PaymentDisplayGroup[] {
  const groups = new Map<string, PaymentWithDetails[]>();

  for (const payment of payments) {
    const receipt = payment.receipt?.trim();
    const key = receipt
      ? JSON.stringify([
          receipt,
          payment.payment_date,
          payment.payment_type,
          payment.follow_up_date,
          payment.is_trial_follow_up,
          payment.follow_up_reason,
          payment.notes,
        ])
      : `payment:${payment.payment_id}`;
    groups.set(key, [...(groups.get(key) ?? []), payment]);
  }

  return [...groups.values()].map((records) => {
    const firstPayment = records[0]!;
    const amountDue = records.reduce(
      (total, record) => total + record.amount_due,
      0,
    );
    const amountPaid = records.reduce(
      (total, record) => total + record.amount_paid,
      0,
    );
    const amountOutstanding = records.reduce(
      (total, record) => total + record.amount_outstanding,
      0,
    );
    const subjects = [
      ...new Set(records.map(({ subject_name }) => subject_name).filter(Boolean)),
    ];

    return {
      records,
      payment: {
        ...firstPayment,
        amount_due: amountDue,
        amount_paid: amountPaid,
        amount_outstanding: amountOutstanding,
        subject_name: subjects.join(", "),
        status: (amountPaid <= 0
          ? "unpaid"
          : amountPaid >= amountDue
            ? "paid"
            : "partial") as PaymentWithDetails["status"],
      },
    };
  });
}

const TermPaymentsTable = ({
  studentId,
  term,
  enrolments,
  payments,
  attendanceRecords,
  onChange,
}: TermPaymentsTableProps) => {
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingPaymentGroup, setEditingPaymentGroup] =
    useState<PaymentDisplayGroup | null>(null);
  const [paymentGroupToDelete, setPaymentGroupToDelete] =
    useState<PaymentDisplayGroup | null>(null);
  const [isDeletingPayment, setIsDeletingPayment] = useState(false);
  const [invoiceGroup, setInvoiceGroup] = useState<PaymentDisplayGroup | null>(null);
  const [paymentDialogMode, setPaymentDialogMode] = useState<"view" | "edit">("edit");
  const paymentRowTrigger = useRef<HTMLTableRowElement>(null);
  const deletePaymentTrigger = useRef<HTMLButtonElement>(null);
  const [enrolmentToDelete, setEnrolmentToDelete] =
    useState<EnrolmentWithClassAndTerm | null>(null);
  const [editingEnrolment, setEditingEnrolment] =
    useState<EnrolmentWithClassAndTerm | null>(null);
  const [classStartDate, setClassStartDate] = useState("");

  const openEditDialog = (group: PaymentDisplayGroup) => {
    paymentRowTrigger.current = null;
    setPaymentDialogMode("edit");
    setEditingPaymentGroup(group);
    setEditDialogOpen(true);
  };

  const deletePayment = async () => {
    if (!paymentGroupToDelete || isDeletingPayment) return;

    setIsDeletingPayment(true);
    try {
      await paymentService.deletePaymentsAsync(
        paymentGroupToDelete.records.map(({ payment_id }) => payment_id),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete payment.");
      return;
    } finally {
      setIsDeletingPayment(false);
    }
    setPaymentGroupToDelete(null);
    toast.success("Payment deleted.");
    onChange();
  };

  const requestDeleteEnrolment = (enrolment: EnrolmentWithClassAndTerm) => {
    const hasPayments = payments.some(
      (payment) => payment.enrolment_id === enrolment.enrolment_id,
    );

    if (hasPayments) {
      toast.error(
        "Delete this enrolment's payment records before removing it.",
      );
      return;
    }

    setEnrolmentToDelete(enrolment);
  };

  const openEnrolmentEditor = (row: EnrolmentSubjectRow) => {
    const enrolment = enrolments.find((item) => item.enrolment_id === row.id);
    if (!enrolment) return;

    const date = new Date(enrolment.enrolment_date);
    setClassStartDate(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    );
    setEditingEnrolment(enrolment);
  };

  const saveEnrolmentDate = async () => {
    if (!editingEnrolment || !classStartDate) return;

    try {
      await enrolmentService.updateEnrolmentDateAsync(
        editingEnrolment.enrolment_id,
        classStartDate,
      );
      toast.success("Class start date updated.");
      setEditingEnrolment(null);
      onChange();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update class start date.",
      );
    }
  };

  const deleteEnrolment = async () => {
    if (!enrolmentToDelete) return;

    try {
      await enrolmentService.deleteEnrolmentAsync(
        enrolmentToDelete.enrolment_id,
      );
      toast.success("Enrolment removed.");
      onChange();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to remove enrolment.",
      );
    } finally {
      setEnrolmentToDelete(null);
    }
  };

  const subjectNames = enrolments
    .map((enrolment) => enrolment.ClassTime.SubjectOffering.subject_name)
    .join(", ");
  const paymentGroups = useMemo(() => groupPaymentRecords(payments), [payments]);

  const textbookClassId = getTextbookFeeEnrolmentId(term.name, enrolments.filter((item) => item.status === "active").map((item) => ({
    id: item.class_id, grade: item.ClassTime.SubjectOffering.grade,
    subjectName: item.ClassTime.SubjectOffering.subject_name, location: item.ClassTime.SubjectOffering.location,
  })));
  const subjectRows: EnrolmentSubjectRow[] = enrolments.map((enrolment) => ({
    id: enrolment.enrolment_id,
    classId: enrolment.class_id,
    subjectName: enrolment.ClassTime.SubjectOffering.subject_name,
    grade: enrolment.ClassTime.SubjectOffering.grade,
    dayOfWeek: enrolment.ClassTime.day_of_week,
    startTime: enrolment.ClassTime.start_time,
    location: enrolment.ClassTime.SubjectOffering.location,
    tutor: enrolment.ClassTime.Tutor
      ? `${enrolment.ClassTime.Tutor.first_name} ${enrolment.ClassTime.Tutor.last_name}`
      : null,
    fees: (getTermFeeInCents(Number(enrolment.ClassTime.SubjectOffering.price_per_term), term.name) +
      (enrolment.class_id === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS : 0)) / 100,
    textbookFee: enrolment.class_id === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS / 100 : 0,
  }));

  const paymentColumns: ReusableTableColumn<PaymentDisplayGroup>[] = ([
    {
      key: "date_paid",
      header: "Date Paid",
      cell: ({ payment }) => formatDate(payment.payment_date),
    },
    {
      key: "amount",
      header: "Amount",
      cell: ({ payment }) =>
        formatCurrency(payment.amount_paid),
    },
    {
      key: "subject",
      header: "Subject",
      cell: ({ payment }) =>
        payment.subject_name || subjectNames || "—",
    },
    {
      key: "payment_type",
      header: "Payment Type",
      cell: ({ payment }) =>
        formatValuesRemoveUnderscores(payment.payment_type),
    },
    {
      key: "is_trial_follow_up",
      header: "Follow-up",
      cell: ({ payment }) => {
        const followUp = payment.follow_up_date
          ? payment.is_trial_follow_up ? "5-week trial" : payment.follow_up_reason || "Other follow up"
          : "—";
        return truncatePaymentText(followUp);
      },
    },
    {
      key: "receipt",
      header: "Receipt Number",
      cell: ({ payment }) => payment.receipt?.trim() || "—",
    },
    {
      key: "notes",
      header: "Notes",
      cell: ({ payment }) => (
        truncatePaymentText(payment.notes || "—")
      ),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (group) => (
        <div className="flex gap-2">
          <Button
            className="bg-blue-600 text-white hover:bg-blue-700"
            size="icon"
            onClick={() => openEditDialog(group)}
            aria-label="Edit payment"
          >
            <Edit className="size-4" />
          </Button>
          <Button
            className="bg-lime-600 text-white hover:bg-lime-700"
            size="icon"
            disabled={group.payment.amount_paid <= 0}
            onClick={() => setInvoiceGroup(group)}
            aria-label="Send receipt"
            title={group.payment.amount_paid > 0 ? "Send receipt" : "A recorded payment is required for a receipt"}
          >
            <FileText className="size-4" />
          </Button>
          <Button
            className="bg-red-600 text-white hover:bg-red-700"
            size="icon"
            onClick={(event) => {
              deletePaymentTrigger.current = event.currentTarget;
              setPaymentGroupToDelete(group);
            }}
            aria-label="Delete payment"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ),
    },
  ] satisfies ReusableTableColumn<PaymentDisplayGroup>[]).map((column) => ({
    ...column,
    headerClassName: "bg-slate-800 border-slate-700 text-white",
  }));

  return (
    <div className="space-y-6">
      {invoiceGroup && (
        <EmailInvoiceDialog
          studentId={studentId}
          termPayments={payments}
          invoice={{
            payment: invoiceGroup.payment,
            paymentRecords: invoiceGroup.records,
            termEnrolments: enrolments,
            term,
            enrolments: enrolments.filter(({ enrolment_id }) =>
              invoiceGroup.records.some(record => record.enrolment_id === enrolment_id),
            ),
          }}
          onClose={() => setInvoiceGroup(null)}
        />
      )}
      <Dialog
        open={paymentGroupToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !isDeletingPayment) setPaymentGroupToDelete(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={() => deletePaymentTrigger.current?.focus()}
        >
          <DialogHeader>
            <DialogTitle>Delete payment?</DialogTitle>
            <DialogDescription>
              Payment{" "}
              {paymentGroupToDelete?.payment.receipt ||
                paymentGroupToDelete?.payment.payment_id}
              {paymentGroupToDelete?.records.length === 1
                ? " and its follow-ups"
                : " and all enrolment allocations"} will be permanently deleted.
              This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPaymentGroupToDelete(null)}
              disabled={isDeletingPayment}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void deletePayment()}
              disabled={isDeletingPayment}
            >
              {isDeletingPayment ? "Deleting…" : "Delete payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReusableDialog
        isOpen={editingEnrolment !== null}
        title="Edit class start date"
        onClose={() => setEditingEnrolment(null)}
        onCancel={() => setEditingEnrolment(null)}
        onConfirm={saveEnrolmentDate}
        confirmText="Save changes"
      >
        {editingEnrolment && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {editingEnrolment.ClassTime.day_of_week}{" "}
              {editingEnrolment.ClassTime.start_time} - {editingEnrolment.ClassTime.end_time}
              {editingEnrolment.ClassTime.Tutor
                ? ` (${editingEnrolment.ClassTime.Tutor.first_name} ${editingEnrolment.ClassTime.Tutor.last_name})`
                : ""}
              {" · "}Term {term.name} {term.year}
            </p>
            <div className="grid gap-2">
              <label htmlFor="edit-class-start-date" className="text-sm font-medium">
                Class Start Date
              </label>
              <input
                id="edit-class-start-date"
                type="date"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                value={classStartDate}
                onChange={(event) => setClassStartDate(event.target.value)}
              />
            </div>
          </div>
        )}
      </ReusableDialog>

      <ReusableDialog
        isOpen={enrolmentToDelete !== null}
        title="Remove enrolment?"
        onClose={() => setEnrolmentToDelete(null)}
        onCancel={() => setEnrolmentToDelete(null)}
        onConfirm={deleteEnrolment}
        confirmText="OK"
      >
        <p className="text-sm text-muted-foreground">
          Remove {enrolmentToDelete?.ClassTime.SubjectOffering.subject_name} (
          Grade {enrolmentToDelete?.ClassTime.SubjectOffering.grade}) from Term{" "}
          {term.name} {term.year}?
        </p>
      </ReusableDialog>

      <PaymentDialog
        term={term}
        enrolments={enrolments}
        isOpen={editDialogOpen}
        payment={editingPaymentGroup?.payment ?? null}
        paymentGroup={editingPaymentGroup?.records}
        readOnly={paymentDialogMode === "view"}
        onEdit={() => setPaymentDialogMode("edit")}
        onCloseAutoFocus={(event) => {
          if (paymentRowTrigger.current) {
            event.preventDefault();
            paymentRowTrigger.current.focus();
            paymentRowTrigger.current = null;
          }
        }}
        onClose={() => {
          setEditDialogOpen(false);
          setEditingPaymentGroup(null);
        }}
        onSaved={() => {
          setEditingPaymentGroup(null);
          onChange();
        }}
      />

      <section className="space-y-3">
        <h3 className="text-lg font-semibold tracking-normal">Subjects</h3>
        <EnrolmentSubjectsTable
          term={term}
          enrolments={subjectRows}
          onEdit={openEnrolmentEditor}
          onDelete={(subjectRow) => {
            const enrolment = enrolments.find(
              (item) => item.enrolment_id === subjectRow.id,
            );
            if (enrolment) requestDeleteEnrolment(enrolment);
          }}
        />
      </section>

      <section className="space-y-3 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold tracking-normal">Payments</h3>
          <AddPaymentButton
            term={term}
            enrolments={enrolments}
            onSaved={onChange}
          />
        </div>

        <ReusableTable
          columns={paymentColumns}
          data={paymentGroups}
          onRowClick={(group, event) => {
            paymentRowTrigger.current = event.currentTarget;
            setPaymentDialogMode("view");
            setEditingPaymentGroup(group);
            setEditDialogOpen(true);
          }}
          getRowKey={(group) => group.records[0]?.payment_id ?? "payment"}
          emptyMessage="No payments recorded for this term."
          containerClassName="border-slate-700 bg-slate-800"
          rowClassName="border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
          emptyCellClassName="bg-slate-800 text-slate-300"
        />
      </section>

      <section className="space-y-3 border-t pt-5">
        <h3 className="text-lg font-semibold tracking-normal">Attendance</h3>

        <StudentAttendanceGrid
          term={term}
          enrolments={enrolments}
          attendanceRecords={attendanceRecords}
        />
      </section>
    </div>
  );
};

export default TermPaymentsTable;
