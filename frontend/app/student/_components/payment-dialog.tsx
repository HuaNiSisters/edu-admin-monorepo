"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addWeeks, format, isValid, parseISO } from "date-fns";
import { toast } from "sonner";
import { ReusableDialog } from "@/components/_reusable/reuseable-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  EnrolmentWithClassAndTerm,
  PaymentStatus,
  PaymentType,
  PaymentWithDetails,
  Term,
} from "@/lib/api/types";
import { enrolmentService, paymentService, termService } from "@/lib/services";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { getCreditValueInCents, getTermFeeInCents } from "@/utils/term-fees";
import { BIOLOGY_TEXTBOOK_FEE_CENTS, getTextbookFeeEnrolmentId } from "@/utils/textbook-fees";
import {
  canEnrolForPayment,
  getPaymentEnrolmentOptions,
  getPaymentTerms,
} from "@/utils/payment-term-options";
import {
  CASH_DISCOUNT_CENTS,
  getCashDiscountEnrolments,
  getCashDiscountSubject,
  getCashDiscountSubjectLabel,
  isCreditEligible,
} from "@/utils/payment-adjustments";

type PaymentDialogProps = {
  term: Term;
  enrolments: EnrolmentWithClassAndTerm[];
  isOpen: boolean;
  payment?: PaymentWithDetails | null;
  paymentGroup?: PaymentWithDetails[];
  readOnly?: boolean;
  onEdit?: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  onClose: () => void;
  onSaved: () => void;
};

type PaymentFormState = {
  amountPaid: string;
  paymentDate: string;
  followUpNeeded: boolean;
  followUpDate: string;
  isTrialFollowUp: boolean;
  followUpReason: string;
  trialStartDate: string;
  trialEndDate: string;
  paymentType: PaymentType | "";
  receipt: string;
  notes: string;
};

type PaymentDialogErrors = Partial<
  Record<
    "amountPaid" | "paymentDate" | "receipt" | "enrolments" | "paymentType" | "followUpDate" | "followUpReason" | "trialStartDate" | "trialEndDate" | "form",
    string
  >
>;

const toDateInputValue = (date?: string | null) => {
  if (!date) return format(new Date(), "yyyy-MM-dd");
  return date.slice(0, 10);
};

const toPaymentDateValue = (date: string) => `${date}T00:00:00`;

const isValidDateInputValue = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));

const getDefaultTrialEndDate = (startDate: string) =>
  isValidDateInputValue(startDate) ? format(addWeeks(parseISO(startDate), 5), "yyyy-MM-dd") : "";

const RequiredMark = () => (
  <span className="text-red-600" aria-hidden="true">
    *
  </span>
);

const PaymentDialog = ({
  term,
  enrolments,
  isOpen,
  payment,
  paymentGroup,
  readOnly = false,
  onEdit,
  onCloseAutoFocus,
  onClose,
  onSaved,
}: PaymentDialogProps) => {
  const paymentRecords = useMemo(
    () => paymentGroup?.length ? paymentGroup : payment ? [payment] : [],
    [payment, paymentGroup],
  );
  const isEditingPayment = paymentRecords.length > 0;
  const [paymentTypes, setPaymentTypes] = useState<PaymentType[]>([]);
  const [studentEnrolments, setStudentEnrolments] = useState(enrolments);
  const [studentPayments, setStudentPayments] = useState<PaymentWithDetails[]>([]);
  const [creditCounts, setCreditCounts] = useState<Record<string, number>>({});
  const [cashDiscounts, setCashDiscounts] = useState<Record<string, boolean>>({});
  const [availableTerms, setAvailableTerms] = useState<Term[]>([term]);
  const [selectedTermId, setSelectedTermId] = useState(term.term_id);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const today = format(new Date(), "yyyy-MM-dd");
  const selectedTerm = availableTerms.find(
    (availableTerm) => availableTerm.term_id === selectedTermId,
  );
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(() =>
    enrolments.map((enrolment) => enrolment.class_id),
  );

  const enrolmentOptions = useMemo(
    () => selectedTerm
      ? getPaymentEnrolmentOptions(enrolments, studentEnrolments, selectedTerm, today)
      : [],
    [enrolments, studentEnrolments, selectedTerm, today],
  );
  const selectedEnrolments = useMemo(
    () =>
      enrolmentOptions.filter((enrolment) =>
        selectedClassIds.includes(enrolment.class_id),
      ),
    [enrolmentOptions, selectedClassIds],
  );
  const discountEnrolments = getCashDiscountEnrolments(selectedEnrolments);
  const termClasses = new Map([
    ...studentEnrolments.filter((item) => item.term_id === selectedTermId && item.status === "active"),
    ...selectedEnrolments.filter((item) => item.term_id !== selectedTermId),
  ].map((item) => [item.class_id, item]));
  const textbookClassId = getTextbookFeeEnrolmentId(selectedTerm?.name ?? term.name,
    [...termClasses.values()].map((item) => ({
      id: item.class_id, grade: item.ClassTime.SubjectOffering.grade,
      subjectName: item.ClassTime.SubjectOffering.subject_name, location: item.ClassTime.SubjectOffering.location,
    })),
  );
  const existingCashDiscount = (enrolment: EnrolmentWithClassAndTerm) => studentPayments.some((item) =>
    item.enrolment_id === enrolment.enrolment_id && item.term_id === selectedTermId && item.cash_discount_cents > 0 &&
    !paymentRecords.some((record) => record.payment_id === item.payment_id),
  );

  const paymentAnchorEnrolmentId = useMemo(
    () => paymentRecords[0]?.enrolment_id ?? selectedEnrolments[0]?.enrolment_id,
    [paymentRecords, selectedEnrolments],
  );

  const [formState, setFormState] = useState<PaymentFormState>({
    amountPaid: "",
    paymentDate: toDateInputValue(),
    followUpNeeded: false,
    followUpDate: "",
    isTrialFollowUp: false,
    followUpReason: "",
    trialStartDate: "",
    trialEndDate: "",
    paymentType: "",
    receipt: "",
    notes: "",
  });
  const trialEndUsesDefault = useRef(false);
  const otherFollowUpDate = useRef("");
  const applyCashDiscount = (enrolment: EnrolmentWithClassAndTerm) => formState.paymentType === "cash" &&
    (cashDiscounts[enrolment.class_id] ?? !isEditingPayment) && !existingCashDiscount(enrolment);
  const followUpDate = formState.followUpDate;
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState<PaymentDialogErrors>({});

  useEffect(() => {
    if (!isOpen) return;

    const initialClassIds = isEditingPayment
      ? enrolments
          .filter((enrolment) =>
            paymentRecords.some((record) => record.enrolment_id === enrolment.enrolment_id),
          )
          .map((enrolment) => enrolment.class_id)
      : enrolments.map((enrolment) => enrolment.class_id);
    setStudentEnrolments(enrolments);
    setAvailableTerms([term]);
    setSelectedTermId(term.term_id);
    setSelectedClassIds(initialClassIds);
    setCreditCounts(Object.fromEntries(enrolments.map((item) => [
      item.class_id,
      paymentRecords.find((record) => record.enrolment_id === item.enrolment_id)?.credit_count ?? 0,
    ])));
    const initialDiscounts: Record<string, boolean> = {};
    for (const record of paymentRecords) {
      const enrolment = enrolments.find((item) => item.enrolment_id === record.enrolment_id);
      if (enrolment && record.cash_discount_cents > 0) initialDiscounts[enrolment.class_id] = true;
    }
    setCashDiscounts(initialDiscounts);
    setErrors({});
    setOptionsError("");

    const studentId = enrolments[0]?.student_id;
    if (!studentId) {
      setOptionsLoading(false);
      return;
    }

    let cancelled = false;
    setOptionsLoading(true);
    const fetchStudentPaymentOptions = async () => {
      try {
        const [allEnrolments, terms, payments] = await Promise.all([
          enrolmentService.getEnrolmentsByStudentIdAsync(studentId),
          termService.getTermsAsync(),
          paymentService.getPaymentsByStudentIdAsync(studentId),
        ]);
        if (cancelled) return;
        setStudentEnrolments(allEnrolments);
        setStudentPayments(payments);
        setAvailableTerms(getPaymentTerms(
          terms, term, allEnrolments, format(new Date(), "yyyy-MM-dd"),
        ));
      } catch (error) {
        if (!cancelled) setOptionsError(
          error instanceof Error ? error.message : "Failed to load payment terms.",
        );
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    };

    fetchStudentPaymentOptions();
    return () => { cancelled = true; };
  }, [enrolments, isEditingPayment, isOpen, paymentRecords, term, optionsAttempt]);

  useEffect(() => {
    if (!isOpen) return;

    const fetchPaymentOptions = async () => {
      const types = await paymentService.getPaymentTypesAsync();
      setPaymentTypes(types);
    };

    fetchPaymentOptions();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const firstPayment = paymentRecords[0];
    trialEndUsesDefault.current = false;
    otherFollowUpDate.current = firstPayment?.is_trial_follow_up ? "" : firstPayment?.follow_up_date?.slice(0, 10) ?? "";
    const defaultPaymentType = firstPayment?.payment_type ?? paymentTypes[0] ?? "";
    setFormState({
      amountPaid: paymentRecords.length
        ? String(paymentRecords.reduce((total, record) => total + record.amount_paid, 0))
        : "",
      paymentDate: toDateInputValue(firstPayment?.payment_date),
      followUpNeeded: Boolean(firstPayment?.follow_up_date),
      followUpDate: (firstPayment?.is_trial_follow_up ? firstPayment.trial_end_date?.slice(0, 10) : undefined)
        ?? firstPayment?.follow_up_date ?? "",
      isTrialFollowUp: Boolean(firstPayment?.is_trial_follow_up),
      followUpReason: firstPayment?.follow_up_reason ?? "",
      trialStartDate: firstPayment?.trial_start_date?.slice(0, 10) ?? "",
      trialEndDate: firstPayment?.trial_end_date?.slice(0, 10) ?? "",
      paymentType: defaultPaymentType,
      receipt: firstPayment?.receipt ?? "",
      notes: firstPayment?.notes ?? "",
    });
  }, [isOpen, paymentRecords, paymentTypes]);

  const selectTerm = (termId: string) => {
    setSelectedTermId(termId);
    const nextTerm = availableTerms.find((item) => item.term_id === termId);
    const existing = studentEnrolments.filter((item) => item.term_id === termId);
    const defaults = existing.length ? existing
      : nextTerm && canEnrolForPayment(nextTerm, today) ? enrolments : [];
    setSelectedClassIds(defaults.map((item) => item.class_id));
    setCreditCounts({});
    setCashDiscounts({});
    setErrors((current) => ({ ...current, form: undefined }));
  };

  const toggleEnrolment = (classId: string, isSelected: boolean) => {
    setSelectedClassIds((current) =>
      isSelected
        ? [...new Set([...current, classId])]
        : current.filter((id) => id !== classId),
    );
    setErrors((current) => ({ ...current, enrolments: undefined }));
  };

  const updateField = <TKey extends keyof PaymentFormState>(
    key: TKey,
    value: PaymentFormState[TKey],
  ) => {
    setFormState((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({
      ...current,
      [key]: undefined,
      ...(key === "paymentDate" ? { followUpDate: undefined } : {}),
      form: undefined,
    }));
  };

  const handleConfirm = async () => {
    if (optionsLoading || optionsError || !selectedTerm) return;
    const amountPaid = Number(formState.amountPaid);
    const nextErrors: PaymentDialogErrors = {};

    if (!formState.amountPaid.trim()) {
      nextErrors.amountPaid = "Amount paid is required.";
    } else if (
      !/^\d+(?:\.\d{1,2})?$/.test(formState.amountPaid) ||
      !Number.isFinite(amountPaid)
    ) {
      nextErrors.amountPaid = "Enter an amount with up to 2 decimal places.";
    }

    if (!formState.paymentDate) {
      nextErrors.paymentDate = "Payment date is required.";
    } else if (!isValidDateInputValue(formState.paymentDate)) {
      nextErrors.paymentDate = "Enter a valid payment date.";
    }

    if (!formState.receipt.trim()) {
      nextErrors.receipt = "Receipt/reference is required.";
    }

    if (selectedEnrolments.length === 0) {
      nextErrors.enrolments = "Select at least one enrolment to pay for.";
    }

    if (!formState.paymentType) {
      nextErrors.paymentType = "Payment type is required.";
    }

    if (formState.followUpNeeded) {
      if (!followUpDate) {
        nextErrors.followUpDate = "Follow-up date is required.";
      } else if (!isValidDateInputValue(followUpDate)) {
        nextErrors.followUpDate = "Enter a valid follow-up date.";
      } else if (
        isValidDateInputValue(formState.paymentDate) &&
        followUpDate < formState.paymentDate
      ) {
        nextErrors.followUpDate =
          "Follow-up date cannot be before the payment date.";
      }
    }

    if (formState.followUpNeeded && formState.isTrialFollowUp) {
      if (!isValidDateInputValue(formState.trialStartDate)) {
        nextErrors.trialStartDate = "Trial start date is required.";
      }
      if (!isValidDateInputValue(formState.trialEndDate)) {
        nextErrors.trialEndDate = "Trial end date is required.";
      } else if (isValidDateInputValue(formState.trialStartDate) && formState.trialEndDate < formState.trialStartDate) {
        nextErrors.trialEndDate = "Trial end date cannot be before the start date.";
      }
    }
    if (formState.followUpNeeded && !formState.isTrialFollowUp && !formState.followUpReason.trim()) {
      nextErrors.followUpReason = "Enter what the follow-up is for.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});

    if (!isEditingPayment) {
      try {
        const targetEnrolments: { enrolment_id: string }[] = [];
        for (const enrolment of selectedEnrolments) {
          const existingEnrolment = studentEnrolments.find(
            (existing) =>
              existing.term_id === selectedTermId &&
              existing.class_id === enrolment.class_id,
          );
          if (existingEnrolment) {
            targetEnrolments.push(existingEnrolment);
            continue;
          }
          if (!selectedTerm || !canEnrolForPayment(selectedTerm, today)) {
            throw new Error("This student is not enrolled in the selected term.");
          }

          const created = await enrolmentService.enrolAsync({
            studentId: enrolment.student_id,
            classId: enrolment.class_id,
            termId: selectedTermId,
            classStartDate: selectedTerm.start_date,
          });
          targetEnrolments.push(created);
        }

        const termNumber = selectedTerm?.name ?? term.name;
        const discountedClassIds = new Set(discountEnrolments.filter(applyCashDiscount).map((item) => item.class_id));
        const feesInCents = selectedEnrolments.map((enrolment, index) => {
          const previousPayments = studentPayments.filter((payment) =>
            payment.enrolment_id === targetEnrolments[index]?.enrolment_id,
          );
          const previousDiscount = previousPayments.reduce((total, payment) => total + payment.cash_discount_cents, 0);
          const credits = previousPayments.reduce((total, payment) => total + payment.credit_count, 0) +
            (creditCounts[enrolment.class_id] ?? 0);
          const price = Number(enrolment.ClassTime.SubjectOffering.price_per_term);
          return Math.max(0, getTermFeeInCents(price, termNumber) +
            (enrolment.class_id === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS : 0) -
            getCreditValueInCents(price, termNumber, credits) - previousDiscount -
            (discountedClassIds.has(enrolment.class_id) ? CASH_DISCOUNT_CENTS : 0));
        });
        const totalDueInCents = feesInCents.reduce((total, fee) => total + fee, 0);
        const amountPaidInCents = Math.round(amountPaid * 100);
        let allocatedPaidInCents = 0;
        const payments = selectedEnrolments.map((_, index) => {
          const targetEnrolment = targetEnrolments[index];
          if (!targetEnrolment) {
            throw new Error("Unable to match a selected enrolment.");
          }
          const amountDueInCents = feesInCents[index]!;
          const amountPaidForEnrolmentInCents =
            index === targetEnrolments.length - 1
              ? amountPaidInCents - allocatedPaidInCents
              : totalDueInCents > 0
                ? Math.floor(
                    (amountPaidInCents * amountDueInCents) / totalDueInCents,
                  )
                : Math.floor(amountPaidInCents / targetEnrolments.length);
          allocatedPaidInCents += amountPaidForEnrolmentInCents;

          return {
            enrolment_id: targetEnrolment.enrolment_id,
            amount_due: amountDueInCents / 100,
            credit_count: creditCounts[selectedEnrolments[index]!.class_id] ?? 0,
            cash_discount_cents: discountedClassIds.has(selectedEnrolments[index]!.class_id) ? CASH_DISCOUNT_CENTS : 0,
            amount_paid: amountPaidForEnrolmentInCents / 100,
            payment_date: formState.paymentDate
              ? toPaymentDateValue(formState.paymentDate)
              : null,
            follow_up_date: formState.followUpNeeded ? followUpDate : null,
            is_trial_follow_up:
              formState.followUpNeeded && formState.isTrialFollowUp,
            follow_up_reason: formState.followUpNeeded && !formState.isTrialFollowUp ? formState.followUpReason.trim() : null,
            trial_start_date: formState.followUpNeeded && formState.isTrialFollowUp ? formState.trialStartDate : null,
            trial_end_date: formState.followUpNeeded && formState.isTrialFollowUp ? formState.trialEndDate : null,
            payment_type: formState.paymentType as PaymentType,
            status: (amountPaidForEnrolmentInCents <= 0
              ? "unpaid"
              : amountPaidForEnrolmentInCents >= amountDueInCents
                ? "paid"
                : "partial") as PaymentStatus,
            receipt: formState.receipt.trim(),
            notes: formState.notes.trim() || null,
          };
        });

        await paymentService.createPaymentsAsync(payments);
      } catch (error) {
        // An enrolment may have been created before a later save failed.
        // Refresh before retrying so it can be reused.
        const studentId = enrolments[0]?.student_id;
        if (studentId) {
          try {
            setStudentEnrolments(await enrolmentService.getEnrolmentsByStudentIdAsync(studentId));
          } catch {
            setOptionsError("Unable to refresh enrolments. Retry loading payment options.");
          }
        }
        setErrors({
          form:
            error instanceof Error
              ? error.message
              : "Failed to save payment.",
        });
        return;
      }
    } else {
      if (!paymentAnchorEnrolmentId) {
        setErrors({ form: "Unable to find the enrolment for this payment." });
        return;
      }

      try {
        const discountRecordIds = new Set(discountEnrolments.filter(applyCashDiscount).map((enrolment) => {
          const records = paymentRecords.filter((record) =>
            record.enrolment_id === enrolment.enrolment_id,
          );
          return (records.find((record) => record.cash_discount_cents > 0) ?? records[0])?.payment_id;
        }));
        const discountForRecord = (record: PaymentWithDetails) => {
          // Preserve older discounts recorded against a different subject.
          if (!getCashDiscountSubject({ subject_name: record.subject_name, location: record.location })) {
            return formState.paymentType === "cash" ? record.cash_discount_cents : 0;
          }
          return discountRecordIds.has(record.payment_id) ? CASH_DISCOUNT_CENTS : 0;
        };
        const creditForRecord = (record: PaymentWithDetails) => {
          const enrolment = enrolments.find((item) => item.enrolment_id === record.enrolment_id);
          const records = paymentRecords.filter((item) => item.enrolment_id === record.enrolment_id);
          const owner = records.find((item) => item.credit_count > 0) ?? records[0];
          return owner?.payment_id === record.payment_id ? creditCounts[enrolment?.class_id ?? ""] ?? 0 : 0;
        };
        const dueForRecord = (record: PaymentWithDetails) => {
          const otherPayments = studentPayments.filter((item) => item.enrolment_id === record.enrolment_id &&
            !paymentRecords.some((edited) => edited.payment_id === item.payment_id));
          const editedRecords = paymentRecords.filter((item) => item.enrolment_id === record.enrolment_id);
          const credits = otherPayments.reduce((total, item) => total + item.credit_count, 0) +
            editedRecords.reduce((total, item) => total + creditForRecord(item), 0);
          const discounts = otherPayments.reduce((total, item) => total + item.cash_discount_cents, 0) +
            editedRecords.reduce((total, item) => total + discountForRecord(item), 0);
          const price = Number(record.subject_price);
          const enrolment = enrolments.find((item) => item.enrolment_id === record.enrolment_id);
          return Math.max(0, getTermFeeInCents(price, selectedTerm.name) +
            (enrolment?.class_id === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS : 0) -
            getCreditValueInCents(price, selectedTerm.name, credits) - discounts);
        };
        const totalDueInCents = paymentRecords.reduce(
          (total, record) => total + dueForRecord(record),
          0,
        );
        const amountPaidInCents = Math.round(amountPaid * 100);
        let allocatedPaidInCents = 0;
        await Promise.all(
          paymentRecords.map((record, index) => {
            const cashDiscount = discountForRecord(record);
            const amountDueInCents = dueForRecord(record);
            const amountPaidForRecordInCents =
              index === paymentRecords.length - 1
                ? amountPaidInCents - allocatedPaidInCents
                : totalDueInCents > 0
                  ? Math.floor(
                      (amountPaidInCents * amountDueInCents) / totalDueInCents,
                    )
                  : Math.floor(amountPaidInCents / paymentRecords.length);
            allocatedPaidInCents += amountPaidForRecordInCents;

            return paymentService.updatePaymentAsync(record.payment_id, {
              enrolment_id: record.enrolment_id,
              amount_due: amountDueInCents / 100,
              credit_count: creditForRecord(record),
              cash_discount_cents: cashDiscount,
              amount_paid: amountPaidForRecordInCents / 100,
              payment_date: formState.paymentDate
                ? toPaymentDateValue(formState.paymentDate)
                : null,
              follow_up_date: formState.followUpNeeded ? followUpDate : null,
              is_trial_follow_up:
                formState.followUpNeeded && formState.isTrialFollowUp,
              follow_up_reason: formState.followUpNeeded && !formState.isTrialFollowUp ? formState.followUpReason.trim() : null,
              trial_start_date: formState.followUpNeeded && formState.isTrialFollowUp ? formState.trialStartDate : null,
              trial_end_date: formState.followUpNeeded && formState.isTrialFollowUp ? formState.trialEndDate : null,
              payment_type: formState.paymentType as PaymentType,
              status: (amountPaidForRecordInCents <= 0
                ? "unpaid"
                : amountPaidForRecordInCents >= amountDueInCents
                  ? "paid"
                  : "partial") as PaymentStatus,
              receipt: formState.receipt.trim(),
              notes: formState.notes.trim() || null,
            });
          }),
        );
      } catch (error) {
        setErrors({
          form:
            error instanceof Error ? error.message : "Failed to save payment.",
        });
        return;
      }
    }

    toast.success(isEditingPayment ? "Payment updated." : "Payment added.");
    onSaved();
    onClose();
  };

  const savePayment = async () => {
    if (readOnly) return;
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    try {
      await handleConfirm();
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  return (
    <ReusableDialog
      isOpen={isOpen}
      title={readOnly ? "Payment details" : isEditingPayment ? "Edit payment" : "Add payment"}
      onClose={onClose}
      onCancel={onClose}
      onConfirm={readOnly ? () => onEdit?.() : savePayment}
      onCloseAutoFocus={onCloseAutoFocus}
      confirmDisabled={!readOnly && (isSaving || optionsLoading || Boolean(optionsError))}
      contentClassName="max-h-[90dvh] overflow-y-auto"
      cancelText={readOnly ? "Close" : "Cancel"}
      confirmText={readOnly ? "Edit" : isEditingPayment ? "Save Payment" : "Add Payment"}
    >
      <fieldset disabled={readOnly} className="grid min-w-0 gap-4">
        {errors.form && (
          <p className="text-sm text-red-600" role="alert">
            {errors.form}
          </p>
        )}
        <div className="grid gap-2">
          <Label>
            Term <RequiredMark />
          </Label>
          <Select
            value={selectedTermId}
            onValueChange={selectTerm}
            disabled={readOnly || isEditingPayment || optionsLoading || Boolean(optionsError)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {availableTerms.map((availableTerm) => (
                <SelectItem
                  key={availableTerm.term_id}
                  value={availableTerm.term_id}
                >
                  {availableTerm.year} Term {availableTerm.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!isEditingPayment && (
            <p className="text-xs text-muted-foreground">
              Previous terms show the student’s enrolments. Saving new classes for a current or future term enrols them in that term.
            </p>
          )}
          {optionsError && (
            <div className="text-sm text-red-600" role="alert">
              {optionsError}{" "}
              <Button type="button" variant="outline" size="sm" onClick={() => setOptionsAttempt((attempt) => attempt + 1)}>
                Retry
              </Button>
            </div>
          )}
        </div>

        <div className="grid gap-2">
          <Label>
            Enrolments <RequiredMark />
          </Label>
          <div
            className={`rounded-md border divide-y ${errors.enrolments ? "border-destructive" : ""}`}
          >
            {enrolmentOptions.map((enrolment) => {
              const classId = enrolment.class_id;
              const subjectOffering = enrolment.ClassTime.SubjectOffering;

              return (
                <label
                  key={classId}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm"
                >
                  <Checkbox
                    checked={selectedClassIds.includes(classId)}
                    disabled={readOnly || isEditingPayment}
                    onCheckedChange={(checked) =>
                      toggleEnrolment(classId, checked === true)
                    }
                  />
                  {subjectOffering.subject_name} (Grade {subjectOffering.grade})
                </label>
              );
            })}
          </div>
          {errors.enrolments && (
            <p className="text-sm text-red-600" role="alert">
              {errors.enrolments}
            </p>
          )}
          {!isEditingPayment && selectedEnrolments.length > 1 && (
            <p className="text-xs text-muted-foreground">
              The amount paid is split across the selected enrolments in
              proportion to their term fees.
            </p>
          )}
        </div>

        <div className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="amount_paid">
              Amount Paid <RequiredMark />
            </Label>
            <Input
              id="amount_paid"
              type="number"
              min="0"
              step="0.01"
              value={formState.amountPaid}
              aria-invalid={Boolean(errors.amountPaid)}
              onChange={(event) =>
                updateField("amountPaid", event.target.value)
              }
            />
            {errors.amountPaid && (
              <p className="text-sm text-red-600" role="alert">
                {errors.amountPaid}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="payment_date">
              Paid At <RequiredMark />
            </Label>
            <Input
              id="payment_date"
              type="date"
              required
              value={formState.paymentDate}
              aria-invalid={Boolean(errors.paymentDate)}
              aria-describedby={errors.paymentDate ? "payment_date_error" : undefined}
              onChange={(event) => {
                const date = event.target.value;
                setFormState((current) => {
                  if (!current.isTrialFollowUp || !trialEndUsesDefault.current) {
                    return { ...current, paymentDate: date };
                  }
                  const startDate = current.trialStartDate === current.paymentDate ? date : current.trialStartDate;
                  const endDate = getDefaultTrialEndDate(startDate);
                  return {
                    ...current,
                    paymentDate: date,
                    trialStartDate: startDate,
                    trialEndDate: endDate,
                    followUpDate: endDate,
                  };
                });
                setErrors((current) => ({ ...current, paymentDate: undefined, followUpDate: undefined, trialStartDate: undefined, trialEndDate: undefined, form: undefined }));
              }}
            />
            {errors.paymentDate && (
              <p id="payment_date_error" className="text-sm text-red-600" role="alert">
                {errors.paymentDate}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label>
              Payment Type <RequiredMark />
            </Label>
            <Select
              value={formState.paymentType}
              disabled={readOnly}
              onValueChange={(value: PaymentType) =>
                updateField("paymentType", value)
              }
            >
              <SelectTrigger
                className="w-full"
                aria-invalid={Boolean(errors.paymentType)}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {paymentTypes.map((paymentType) => (
                  <SelectItem key={paymentType} value={paymentType}>
                    {formatValuesRemoveUnderscores(paymentType)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.paymentType && (
              <p className="text-sm text-red-600" role="alert">
                {errors.paymentType}
              </p>
            )}
          </div>
        </div>

        <section className="grid gap-4 rounded-md border bg-muted/40 p-4">
          <div className="grid gap-2">
            <Label>Credits per enrolment</Label>
            {selectedEnrolments.length === 0 && (
              <p className="text-sm text-muted-foreground">Select an enrolment to enter credits.</p>
            )}
            {selectedEnrolments.map((enrolment) => {
              const offering = enrolment.ClassTime.SubjectOffering;
              const eligible = isCreditEligible(offering);
              const creditValue = getCreditValueInCents(
                Number(offering.price_per_term), selectedTerm?.name ?? term.name, creditCounts[enrolment.class_id] ?? 0,
              );
              const campus = offering.location === "parramatta" ? "Parramatta"
                : offering.location === "cabramatta_and_canley_vale" ? "Canley Heights" : "Online";
              return (
                <div key={enrolment.class_id} className={`flex flex-wrap items-center justify-between gap-2 ${!eligible ? "text-muted-foreground" : ""}`}>
                  <div>
                    <span className="text-sm">{offering.subject_name} · {campus}</span>
                    {!eligible && (
                      <p className="text-xs text-muted-foreground">This subject has no credits.</p>
                    )}
                    {eligible && creditValue > 0 && (
                      <p className="text-xs text-muted-foreground">Deduction: ${(creditValue / 100).toFixed(2)}</p>
                    )}
                  </div>
                  <Select
                    value={String(eligible ? creditCounts[enrolment.class_id] ?? 0 : 0)}
                    disabled={readOnly || !eligible}
                    onValueChange={(value) => setCreditCounts((current) => ({ ...current, [enrolment.class_id]: Number(value) }))}
                  >
                    <SelectTrigger className="w-32" aria-label={`Credits for ${offering.subject_name} at ${campus}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">0 credits</SelectItem>
                      <SelectItem value="1">1 credit</SelectItem>
                      <SelectItem value="2">2 credits</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>
          {formState.paymentType === "cash" && discountEnrolments.length > 0 && (
            <div className="grid gap-2 border-t pt-3">
              <Label>Discounts</Label>
              {discountEnrolments.map((enrolment) => (
                <div key={enrolment.class_id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={existingCashDiscount(enrolment) || (cashDiscounts[enrolment.class_id] ?? !isEditingPayment)}
                      disabled={readOnly || existingCashDiscount(enrolment)}
                      onCheckedChange={(checked) => setCashDiscounts((current) => ({ ...current, [enrolment.class_id]: checked === true }))}
                    />
                    <span>
                      {getCashDiscountSubjectLabel(getCashDiscountSubject(enrolment.ClassTime.SubjectOffering)!)}
                      <span className="block text-xs text-muted-foreground">
                        Grade {enrolment.ClassTime.SubjectOffering.grade} · {enrolment.ClassTime.day_of_week} · {enrolment.ClassTime.start_time.slice(0, 5)}
                      </span>
                    </span>
                  </label>
                  <span className="font-medium">{existingCashDiscount(enrolment) ? "Already applied" : "−$20.00"}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="receipt">
              Receipt / Reference <RequiredMark />
            </Label>
            <Input
              id="receipt"
              value={formState.receipt}
              aria-invalid={Boolean(errors.receipt)}
              onChange={(event) => updateField("receipt", event.target.value)}
            />
            {errors.receipt && (
              <p className="text-sm text-red-600" role="alert">
                {errors.receipt}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-3">
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={formState.followUpNeeded && formState.isTrialFollowUp}
                disabled={readOnly}
                onCheckedChange={(checked) => {
                  const useTrial = checked === true;
                  trialEndUsesDefault.current = useTrial;
                  setFormState((current) => ({
                    ...current,
                    followUpNeeded: useTrial,
                    isTrialFollowUp: useTrial,
                    followUpDate: useTrial ? getDefaultTrialEndDate(current.paymentDate) : "",
                    trialStartDate: useTrial ? current.paymentDate : "",
                    trialEndDate: useTrial ? getDefaultTrialEndDate(current.paymentDate) : "",
                  }));
                  setErrors((current) => ({ ...current, followUpDate: undefined, followUpReason: undefined, trialStartDate: undefined, trialEndDate: undefined, form: undefined }));
                }}
              />
              5-week trial
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={formState.followUpNeeded && !formState.isTrialFollowUp}
                disabled={readOnly}
                onCheckedChange={(checked) => {
                  const useOther = checked === true;
                  trialEndUsesDefault.current = false;
                  setFormState((current) => ({
                    ...current,
                    followUpNeeded: useOther,
                    isTrialFollowUp: false,
                    followUpDate: useOther ? otherFollowUpDate.current : current.followUpDate,
                    trialStartDate: "",
                    trialEndDate: "",
                  }));
                  setErrors((current) => ({ ...current, followUpDate: undefined, followUpReason: undefined, trialStartDate: undefined, trialEndDate: undefined, form: undefined }));
                }}
              />
              Other Follow Up
            </label>
          </div>
          {formState.followUpNeeded && !formState.isTrialFollowUp && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="follow_up_reason">What is the follow-up for? <RequiredMark /></Label>
                <Input
                  id="follow_up_reason" required value={formState.followUpReason}
                  aria-invalid={Boolean(errors.followUpReason)}
                  aria-describedby={errors.followUpReason ? "follow_up_reason_error" : undefined}
                  onChange={(event) => updateField("followUpReason", event.target.value)}
                />
                {errors.followUpReason && <p id="follow_up_reason_error" role="alert" className="text-sm text-red-600">{errors.followUpReason}</p>}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="follow_up_date">Follow-up Date <RequiredMark /></Label>
                <Input
                  id="follow_up_date" type="date" required value={followUpDate}
                  className="w-auto"
                  aria-invalid={Boolean(errors.followUpDate)}
                  aria-describedby={errors.followUpDate ? "follow_up_date_error" : undefined}
                  onChange={(event) => {
                    otherFollowUpDate.current = event.target.value;
                    updateField("followUpDate", event.target.value);
                  }}
                />
                {errors.followUpDate && <p id="follow_up_date_error" role="alert" className="text-sm text-red-600">{errors.followUpDate}</p>}
              </div>
            </>
          )}
        </div>

        {formState.followUpNeeded && formState.isTrialFollowUp && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="trial_start_date">Trial start date <RequiredMark /></Label>
              <Input
                id="trial_start_date" type="date" required value={formState.trialStartDate}
                aria-invalid={Boolean(errors.trialStartDate)}
                aria-describedby={errors.trialStartDate ? "trial_start_date_error" : undefined}
                onChange={(event) => {
                  const startDate = event.target.value;
                  const endDate = getDefaultTrialEndDate(startDate);
                  trialEndUsesDefault.current = true;
                  setFormState((current) => ({
                    ...current,
                    trialStartDate: startDate,
                    trialEndDate: endDate,
                    followUpDate: endDate,
                  }));
                  setErrors((current) => ({ ...current, trialStartDate: undefined, trialEndDate: undefined, followUpDate: undefined, form: undefined }));
                }}
              />
              {errors.trialStartDate && <p id="trial_start_date_error" role="alert" className="text-sm text-red-600">{errors.trialStartDate}</p>}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="trial_end_date">Trial end date <RequiredMark /></Label>
              <Input
                id="trial_end_date" type="date" required value={formState.trialEndDate}
                min={formState.trialStartDate || undefined}
                aria-invalid={Boolean(errors.trialEndDate)}
                aria-describedby={errors.trialEndDate ? "trial_end_date_error" : undefined}
                onChange={(event) => {
                  const date = event.target.value;
                  trialEndUsesDefault.current = false;
                  setFormState((current) => ({ ...current, trialEndDate: date, followUpDate: date }));
                  setErrors((current) => ({ ...current, trialEndDate: undefined, followUpDate: undefined, form: undefined }));
                }}
              />
              {errors.trialEndDate && <p id="trial_end_date_error" role="alert" className="text-sm text-red-600">{errors.trialEndDate}</p>}
            </div>
          </div>
        )}

        <div className="grid gap-2">
          <Label htmlFor="payment_notes">Notes</Label>
          <Textarea
            id="payment_notes"
            value={formState.notes}
            onChange={(event) => updateField("notes", event.target.value)}
          />
        </div>
      </fieldset>
    </ReusableDialog>
  );
};

export default PaymentDialog;
