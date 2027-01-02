"use client";

import { SCHOOL_GRADE_OPTIONS } from "@/utils/school-grades";
import { useEffect, useMemo, useState } from "react";
import { ColumnFiltersState } from "@tanstack/react-table";
import { StudentOwing } from "@/lib/api/types/owing";
import FilterContent from "@/components/filter-content";
import { FilterRow } from "@/components/filter-row";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Loader2, Printer, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import {
  createOwingColumns,
  OWING_SENT_FILTER_ID,
  type StudentOwingRow,
} from "./owings-columns";
import { useRouter } from "next/navigation";
import { smsService } from "@/lib/services";
import type { OwingSmsSend, SMSTemplateSummary } from "@/lib/api/types/sms";
import { toSmsPhoneNumber } from "@/utils/phone-utils";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useTeachingTutors } from "@/hooks/use-teaching-tutors";
import { getTutorFilterOptions } from "@/utils/tutor-filter-options";
import type { Term } from "@/lib/api/types";
import SendInvoicesDialog from "./send-invoices-dialog";
import { SelectionSummary } from "@/components/selection-summary";
import { SmsConfigurationError } from "@/lib/utils/sms-errors";
import { getOwingInvoiceHistory } from "@/lib/services/student-invoice-email";
import { PreviousSms } from "@/components/previous-sms";

const currency = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});
const dateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayInMilliseconds = 24 * 60 * 60 * 1000;
const DAY_ORDER = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

type OwingPaymentFilter = "all" | "unpaid" | "follow-up";

function formatOwingLocation(location: string) {
  return location === "cabramatta_and_canley_vale"
    ? "Cabramatta & Canley Vale"
    : formatValuesRemoveUnderscores(location);
}

function groupOwings(owings: StudentOwing[]): StudentOwingRow[] {
  const groups = new Map<string, StudentOwing[]>();
  for (const owing of owings) {
    const key = JSON.stringify([owing.student_id, owing.term_id]);
    groups.set(key, [...(groups.get(key) ?? []), owing]);
  }

  return [...groups.entries()].map(([rowKey, enrolments]) => {
    const firstOwing = enrolments[0]!;
    const classSummaries = enrolments.map(
      (owing) =>
        `Y${owing.grade} ${owing.subject_name} ${owing.day_of_week} ${owing.start_time.slice(0, 5)}${owing.tutor ? ` - ${owing.tutor}` : ""} (${formatOwingLocation(owing.location)})`,
    );
    const subjects = [
      ...new Set(
        enrolments.map(
          ({ subject_name, grade }) => `${subject_name} (Grade ${grade})`,
        ),
      ),
    ];
    const tutors = [...new Set(enrolments.map(({ tutor }) => tutor).filter(Boolean))];

    return {
      ...firstOwing,
      row_key: rowKey,
      enrolments,
      class_summaries: classSummaries,
      last_sent_at_by_template: {},
      amount_outstanding: enrolments.reduce(
        (total, owing) => total + owing.amount_outstanding,
        0,
      ),
      subject_name: subjects.join(", "),
      day_of_week: [...new Set(enrolments.map(({ day_of_week }) => day_of_week))].join(", "),
      start_time: [...new Set(enrolments.map(({ start_time }) => start_time))].join(", "),
      tutor: tutors.join(", "),
      sent_templates: [],
    };
  });
}

type OwingRecipient = {
  label: string;
  phone: string;
  phoneNumber: string | null;
};

function getOwingRecipients(owing: StudentOwing): OwingRecipient[] {
  const candidates: OwingRecipient[] = [
    {
      label: `Student: ${owing.student_name}`,
      phone: owing.student_mobile,
      phoneNumber: toSmsPhoneNumber(owing.student_mobile),
    },
    ...owing.parents.map((parent) => ({
      label: `Parent: ${parent.name}`,
      phone: parent.phone,
      phoneNumber: toSmsPhoneNumber(parent.phone),
    })),
  ];
  const seenPhoneNumbers = new Set<string>();
  return candidates.filter(({ phoneNumber }) => {
    if (!phoneNumber) return true;
    if (seenPhoneNumbers.has(phoneNumber)) return false;
    seenPhoneNumbers.add(phoneNumber);
    return true;
  });
}

function getOwingTemplateValues(
  owing?: StudentOwing | StudentOwingRow,
): Record<string, string> {
  if (!owing) return {};
  const [parent1] = owing.parents;
  const enrolments = "enrolments" in owing ? owing.enrolments : [owing];
  const grades = [...new Set(enrolments.map(({ grade }) => String(grade)))];
  const locations = [
    ...new Set(
      enrolments.map(({ location }) => formatValuesRemoveUnderscores(location)),
    ),
  ];

  const startDay = Date.parse(
    `${owing.term_start_date.slice(0, 10)}T00:00:00Z`,
  );
  const endDay = Date.parse(`${owing.term_end_date.slice(0, 10)}T00:00:00Z`);
  const today = new Date();
  const todayDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  const numberOfWeeks = Math.max(
    1,
    Math.ceil(
      (endDay - startDay + dayInMilliseconds) / (7 * dayInMilliseconds),
    ),
  );
  const currentWeek = Math.min(
    numberOfWeeks,
    Math.max(
      1,
      Math.floor((todayDay - startDay) / (7 * dayInMilliseconds)) + 1,
    ),
  );

  return {
    "student.full_name": owing.student_name,
    "student.first_name": owing.student_first_name,
    "student.last_name": owing.student_last_name,
    "student.mobile": owing.student_mobile,
    "parent1.full_name": parent1?.name ?? "",
    "parent1.first_name": parent1?.first_name ?? "",
    "parent1.last_name": parent1?.last_name ?? "",
    "parent1.phone": parent1?.phone ?? "",
    "term.week_number": String(currentWeek),
    "term.number": String(owing.term_name),
    "term.year": String(owing.term_year),
    "term.label": owing.term_label,
    "term.n_weeks": String(numberOfWeeks),
    "term.start_date": dateFormatter.format(new Date(startDay)),
    "term.end_date": dateFormatter.format(new Date(endDay)),
    "invoice.amount_due": currency.format(owing.amount_outstanding),
    "subject.name": owing.subject_name,
    "subject.grade": grades.join(", "),
    "subject.location": locations.join(", "),
    "class.day_of_week": owing.day_of_week,
    "class.start_time": owing.start_time,
    ...(owing.tutor && { "class.tutor": owing.tutor }),
  };
}

export default function OwingsList({ owings, terms }: { owings: StudentOwing[]; terms: Term[] }) {
  const router = useRouter();
  const { currentUser } = useAuth();
  const canViewInvoiceHistory = ["admin", "reception"].includes(currentUser?.app_metadata?.role ?? "");
  const teachingTutors = useTeachingTutors(currentUser?.app_metadata?.role);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [paymentFilter, setPaymentFilter] = useState<OwingPaymentFilter>("all");
  const [isExporting, setIsExporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [invoiceTargets, setInvoiceTargets] = useState<StudentOwingRow[] | null>(null);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [templates, setTemplates] = useState<SMSTemplateSummary[]>([]);
  const [templateContent, setTemplateContent] = useState("");
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [previewOwingKey, setPreviewOwingKey] = useState("");
  const [owingSmsSends, setOwingSmsSends] = useState<OwingSmsSend[]>([]);
  const completedRecipientKeys = useMemo(
    () =>
      new Set(
        owingSmsSends.map(
          (send) =>
            `${send.template_id}:${send.enrolment_id}:${send.term_id}:${send.phone_number}`,
        ),
      ),
    [owingSmsSends],
  );
  const [mockSend, setMockSend] = useState(false);
  const [smsSender, setSmsSender] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [reloadStatus, setReloadStatus] = useState(0);
  const [invoiceSentAt, setInvoiceSentAt] = useState<Record<string, string>>({});
  const [invoiceHistoryLoading, setInvoiceHistoryLoading] = useState(false);
  const [invoiceHistoryError, setInvoiceHistoryError] = useState(false);
  const owingRows = useMemo(() => groupOwings(owings), [owings]);
  useEffect(() => {
    if (!canViewInvoiceHistory) return;
    let active = true;
    setInvoiceHistoryLoading(true);
    setInvoiceHistoryError(false);
    getOwingInvoiceHistory(owingRows.map(row => ({ studentId: row.student_id, termId: row.term_id })))
      .then(sends => {
        if (!active) return;
        setInvoiceSentAt(current => {
          const next: Record<string, string> = {};
          for (const send of sends) next[JSON.stringify([send.studentId, send.termId])] = send.sentAt;
          for (const [key, date] of Object.entries(current)) {
            if (!next[key] || Date.parse(date) > Date.parse(next[key])) next[key] = date;
          }
          return next;
        });
      })
      .catch(() => { if (active) setInvoiceHistoryError(true); })
      .finally(() => { if (active) setInvoiceHistoryLoading(false); });
    return () => { active = false; };
  }, [canViewInvoiceHistory, owingRows]);
  const owingsWithStatus = useMemo(
    () =>
      owingRows.map((owing) => {
        const recipients = getOwingRecipients(owing);
        const lastSentAtByTemplate: Record<string, string> = {};
        const sentTemplates = templates.filter((template) => {
          const templateSends = owingSmsSends.filter(
            (send) =>
              send.template_id === template.id &&
              send.term_id === owing.term_id &&
              owing.enrolments.some(
                (enrolment) => enrolment.enrolment_id === send.enrolment_id,
              ) &&
              recipients.some(
                (recipient) => recipient.phoneNumber === send.phone_number,
              ),
          );
          const lastSentAt = templateSends.reduce<string | undefined>(
            (latest, send) =>
              !latest || Date.parse(send.sent_at) > Date.parse(latest)
                ? send.sent_at
                : latest,
            undefined,
          );
          if (lastSentAt) lastSentAtByTemplate[template.id] = lastSentAt;

          return (
            recipients.length > 0 &&
            recipients.every(
              (recipient) =>
                recipient.phoneNumber &&
                owing.enrolments.some((enrolment) =>
                  completedRecipientKeys.has(
                    `${template.id}:${enrolment.enrolment_id}:${owing.term_id}:${recipient.phoneNumber}`,
                  ),
                ),
            )
          );
        });

        return {
          ...owing,
          last_sent_at_by_template: lastSentAtByTemplate,
          sent_templates: sentTemplates.map(({ id }) => id),
        };
      }),
    [owingRows, templates, owingSmsSends, completedRecipientKeys],
  );
  const paymentFilteredOwings = useMemo(
    () => owingsWithStatus.filter(({ breakdown }) =>
      paymentFilter === "all" ||
      (paymentFilter === "unpaid" ? breakdown.paid_cents === 0 : breakdown.paid_cents > 0),
    ),
    [owingsWithStatus, paymentFilter],
  );
  const allSelected =
    paymentFilteredOwings.length > 0 &&
    paymentFilteredOwings.every(({ row_key }) => selectedIds.has(row_key));

  const columns = useMemo(
    () =>
      createOwingColumns({
        selectedIds,
        allSelected,
        onToggleSelected: (enrolmentId, selected) => {
          setSelectedIds((previous) => {
            const next = new Set(previous);
            if (selected) next.add(enrolmentId);
            else next.delete(enrolmentId);
            return next;
          });
        },
        onToggleAll: (selected) => {
          setSelectedIds(
            selected
              ? new Set(paymentFilteredOwings.map((owing) => owing.row_key))
              : new Set(),
          );
        },
        templates,
        statusLoading,
        statusError,
        showInvoiceStatus: canViewInvoiceHistory,
        invoiceSentAt,
        invoiceHistoryLoading,
        invoiceHistoryError,
      }),
    [allSelected, paymentFilteredOwings, selectedIds, templates, statusLoading, statusError,
      canViewInvoiceHistory, invoiceSentAt, invoiceHistoryLoading, invoiceHistoryError],
  );

  const termOptions = useMemo(
    () => terms.map((term) => `Term ${term.name} ${term.year}`),
    [terms],
  );
  const gradeOptions = SCHOOL_GRADE_OPTIONS;
  const subjectOptions = useMemo(
    () => [...new Set(owings.map((owing) => owing.subject_name))].sort(),
    [owings],
  );
  const classDayOptions = useMemo(
    () =>
      [...new Set(owings.map((owing) => owing.day_of_week))].sort(
        (a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b),
      ),
    [owings],
  );
  const tutorOptions = useMemo(
    () => getTutorFilterOptions(owings.map(({ tutor }) => tutor), teachingTutors),
    [owings, teachingTutors],
  );
  const locationOptions = useMemo(
    () =>
      [
        ...new Set(
          owings.map((owing) => formatValuesRemoveUnderscores(owing.location)),
        ),
      ].sort(),
    [owings],
  );
  const hasActiveFilters = columnFilters.length > 0;
  const searchValue =
    (columnFilters.find((filter) => filter.id === "student_name")
      ?.value as string) ?? "";

  useEffect(() => {
    let cancelled = false;
    setStatusLoading(true);
    setStatusError("");
    Promise.all([
      smsService.getSMSTemplatesAsync(),
      smsService.getOwingSmsSendsAsync(),
      smsService.getSmsSendMode(),
    ])
      .then(([loadedTemplates, sends, mode]) => {
        if (cancelled) return;
        const owingTemplates = loadedTemplates.filter(
          (template) => template.category === "owing",
        );
        setTemplates(owingTemplates);
        setMockSend(mode.mock);
        setSmsSender(mode.sender ?? null);
        setOwingSmsSends(sends);
        setSelectedTemplate((current) =>
          owingTemplates.some(({ id }) => id === current)
            ? current
            : (owingTemplates[0]?.id ?? ""),
        );
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setStatusError(error instanceof SmsConfigurationError ? error.message : "Unable to load SMS templates and sent status.");
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadStatus]);

  useEffect(() => {
    if (!selectedTemplate || !sendDialogOpen) {
      setTemplateContent("");
      return;
    }
    let cancelled = false;
    setTemplateLoading(true);
    setTemplateError("");
    smsService
      .getSMSTemplateByIdAsync(selectedTemplate)
      .then((template) => {
        if (!cancelled) setTemplateContent(template.content);
      })
      .catch((error: unknown) => {
        if (!cancelled) setTemplateError(error instanceof SmsConfigurationError ? error.message : "Unable to load this SMS template.");
      })
      .finally(() => {
        if (!cancelled) setTemplateLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTemplate, sendDialogOpen]);

  const selectedOwings = owingsWithStatus.filter(({ row_key }) =>
    selectedIds.has(row_key),
  );
  const previousSms = selectedOwings.flatMap((owing) => {
    const enrolmentIds = new Set(owing.enrolments.map((item) => item.enrolment_id));
    return owingSmsSends
      .filter((send) => send.term_id === owing.term_id && enrolmentIds.has(send.enrolment_id))
      .map((send) => ({
        key: JSON.stringify([send.enrolment_id, send.term_id, send.template_id, send.phone_number]),
        studentName: `${owing.student_name} · ${owing.term_label}`,
        templateName: templates.find((template) => template.id === send.template_id)?.name ?? "SMS template",
        phone: send.phone_number,
        sentAt: send.sent_at,
      }));
  });
  const previewOwing =
    selectedOwings.find(({ row_key }) => row_key === previewOwingKey) ??
    selectedOwings[0];
  const previewValues = getOwingTemplateValues(previewOwing);
  const usedVariables = [
    ...new Set(
      [...templateContent.matchAll(/{{(.*?)}}/g)]
        .map((match) => match[1]?.trim())
        .filter((variable): variable is string => Boolean(variable)),
    ),
  ];
  const preview = templateContent.replace(
    /{{(.*?)}}/g,
    (match, variable: string) => previewValues[variable.trim()] ?? match,
  );
  const sendTargets = selectedOwings.flatMap((owing) =>
    getOwingRecipients(owing).map((recipient) => ({
      owing,
      recipient,
      completed: Boolean(
        recipient.phoneNumber &&
          owing.enrolments.some((enrolment) =>
            completedRecipientKeys.has(
              `${selectedTemplate}:${enrolment.enrolment_id}:${owing.term_id}:${recipient.phoneNumber}`,
            ),
          ),
      ),
    })),
  );
  const pendingTargets = sendTargets.filter(
    ({ completed }) => !completed,
  );
  const sendBlockers = pendingTargets.flatMap(({ owing, recipient }) => {
    const values = getOwingTemplateValues(owing);
    const missingVariables = usedVariables.filter(
      (variable) => !values[variable]?.trim(),
    );
    const problems = [
      ...(!recipient.phoneNumber
        ? [`invalid or missing mobile number: ${recipient.phone || "none"}`]
        : []),
      ...(missingVariables.length
        ? [`missing ${missingVariables.join(", ")}`]
        : []),
    ];
    return problems.length
      ? [
          `${recipient.label} (${owing.term_label}, ${owing.subject_name}): ${problems.join("; ")}`,
        ]
      : [];
  });

  async function sendMessages() {
    if (
      isSending ||
      statusLoading ||
      Boolean(statusError) ||
      !selectedTemplate ||
      !templateContent.trim() ||
      !pendingTargets.length ||
      sendBlockers.length
    )
      return;

    setIsSending(true);
    setSendError("");
    const failed: typeof pendingTargets = [];
    const newlyCompletedSends: OwingSmsSend[] = [];
    let configurationError = "";
    for (const [index, target] of pendingTargets.entries()) {
      const { owing, recipient } = target;
      const phoneNumber = recipient.phoneNumber;
      if (!phoneNumber) {
        failed.push(target);
        continue;
      }
      const values = getOwingTemplateValues(owing);
      const variables = Object.fromEntries(
        usedVariables.map((variable) => [variable, values[variable]]),
      );
      try {
        await smsService.sendSMSTemplateAsync(
          selectedTemplate,
          phoneNumber,
          variables,
          { enrolmentId: owing.enrolment_id, termId: owing.term_id },
        );
        newlyCompletedSends.push({
          template_id: selectedTemplate,
          enrolment_id: owing.enrolment_id,
          term_id: owing.term_id,
          phone_number: phoneNumber,
          sent_at: new Date().toISOString(),
        });
      } catch (error: unknown) {
        if (error instanceof SmsConfigurationError) {
          configurationError = error.message;
          failed.push(...pendingTargets.slice(index));
          break;
        }
        failed.push(target);
      }
    }

    if (newlyCompletedSends.length) {
      setOwingSmsSends((previous) => {
        const sendsByKey = new Map(
          previous.map((send) => [
            `${send.template_id}:${send.enrolment_id}:${send.term_id}:${send.phone_number}`,
            send,
          ]),
        );
        for (const send of newlyCompletedSends) {
          sendsByKey.set(
            `${send.template_id}:${send.enrolment_id}:${send.term_id}:${send.phone_number}`,
            send,
          );
        }
        return [...sendsByKey.values()];
      });
    }
    const sentCount = newlyCompletedSends.length;
    if (sentCount) {
      toast.success(
        mockSend
          ? `Marked ${sentCount} mock messages as sent. No SMS was sent.`
          : `Sent ${sentCount} text ${sentCount === 1 ? "message" : "messages"}.`,
      );
    }
    if (failed.length) {
      setSendError(
        configurationError || `${failed.length} ${failed.length === 1 ? "message failed" : "messages failed"} to send. Only those recipients will be retried.`,
      );
      setSelectedIds(new Set(failed.map(({ owing }) => owing.row_key)));
    } else {
      setSelectedIds(new Set());
      setSendDialogOpen(false);
    }
    setIsSending(false);
  }

  return (
    <div className="relative space-y-3">
      <h1 className="text-2xl font-semibold">Owings</h1>
      {mockSend && (
        <p
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
        >
          Mock SMS mode: sending saves the Sent status, but no SMS is sent.
          These checkmarks persist even after mock mode is disabled.
        </p>
      )}
      {statusError && (
        <div
          role="alert"
          className="flex items-center gap-2 text-sm text-destructive"
        >
          {statusError}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadStatus((value) => value + 1)}
          >
            Retry
          </Button>
        </div>
      )}
      <div className="space-y-2">
        <ToggleGroup
          type="single"
          variant="outline"
          value={paymentFilter}
          onValueChange={(value) => {
            if (!value) return;
            setPaymentFilter(value as OwingPaymentFilter);
            setSelectedIds(new Set());
          }}
          aria-label="Filter owings by payment status"
        >
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="unpaid">No payment</ToggleGroupItem>
          <ToggleGroupItem value="follow-up">Partially paid</ToggleGroupItem>
        </ToggleGroup>
        <FilterRow primary>
        <FilterContent
          searchable
          filterValue="grade"
          filterName="Grades"
          placeholderName="Grade"
          options={gradeOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="subject_name"
          filterName="Subjects"
          placeholderName="Subject"
          options={subjectOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="class_day"
          filterName="Days"
          placeholderName="Day"
          options={classDayOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <div className="flex flex-col gap-1">
          <span className="sr-only">Start Time</span>
          <Input
            type="time" aria-label="Start Time"
            step="60"
            className="w-full"
            value={
              (columnFilters.find((filter) => filter.id === "start_time")
                ?.value as string) ?? ""
            }
            onChange={(event) => {
              const value = event.target.value;
              setColumnFilters((previous) => {
                const otherFilters = previous.filter(
                  (filter) => filter.id !== "start_time",
                );
                return value
                  ? [...otherFilters, { id: "start_time", value }]
                  : otherFilters;
              });
            }}
          />
        </div>
        </FilterRow>
        <FilterRow>
        <FilterContent searchable
          filterValue="term_label"
          filterName="Terms"
          placeholderName="Term"
          options={termOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="location"
          filterName="Locations"
          placeholderName="Location"
          options={locationOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          filterValue="tutor"
          searchable
          filterName="Tutors"
          placeholderName="Tutor"
          options={tutorOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <Input
          className="h-9 w-full"
          placeholder="Search student"
          value={searchValue}
          onChange={(event) => {
            const value = event.target.value;
            setColumnFilters((previous) => {
              const others = previous.filter(
                (filter) => filter.id !== "student_name",
              );
              return value
                ? [...others, { id: "student_name", value }]
                : others;
            });
          }}
        />
        </FilterRow>
        {hasActiveFilters && (
          <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            onClick={() => setColumnFilters([])}
          >
            <X className="size-3.5" /> Clear filters
          </Button>
          </div>
        )}
      </div>
      <DataTable
        columns={columns}
        data={paymentFilteredOwings}
        renderToolbar={(rows) => (
          <div className="mb-3">
            <Button
              variant="outline"
              size="sm"
              className="absolute right-0 top-0 hover:bg-muted hover:text-foreground dark:hover:bg-muted dark:hover:text-foreground"
              disabled={!rows.length || isExporting}
              onClick={async () => {
                setIsExporting(true);
                try {
                  const { downloadOwingReport } = await import("@/lib/utils/owing-report");
                  await downloadOwingReport(rows, templates);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not create the PDF.");
                } finally {
                  setIsExporting(false);
                }
              }}
            >
              {isExporting ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
              Print
            </Button>
            <div className="mt-2 flex items-center justify-between gap-3">
              <SelectionSummary count={selectedIds.size} onClear={() => setSelectedIds(new Set())} />
              <div className="flex gap-2">
                <Button
                  disabled={!selectedOwings.length || statusLoading || Boolean(statusError)}
                  onClick={() => setSendDialogOpen(true)}
                >
                  Send SMS
                </Button>
                <Button disabled={!selectedOwings.length}
                  onClick={() => setInvoiceTargets(selectedOwings)}>
                  Send email
                </Button>
              </div>
            </div>
          </div>
        )}
        onRowClick={(row) => router.push(`/student/${row.student_id}`)}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        columnVisibility={{
          grade: false,
          subject_name: false,
          location: false,
          tutor: false,
          class_day: false,
          start_time: false,
          [OWING_SENT_FILTER_ID]: false,
        }}
      />

      {invoiceTargets && <SendInvoicesDialog rows={invoiceTargets} onClose={() => setInvoiceTargets(null)}
        onSent={(key, sentAt) => setInvoiceSentAt(current => ({ ...current, [key]: sentAt }))} />}

      <Dialog
        open={sendDialogOpen}
        onOpenChange={(open) => {
          if (!isSending) setSendDialogOpen(open);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Select SMS Template</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {!mockSend && (
              <p className="text-sm text-muted-foreground">From: {smsSender || "Not configured"}</p>
            )}
            {mockSend && (
              <p
                role="status"
                className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
              >
                Mock SMS mode — this records sent status without sending any
                SMS.
              </p>
            )}
            <Select
              disabled={isSending || statusLoading || Boolean(statusError) || !templates.length}
              value={selectedTemplate}
              onValueChange={(templateId) => {
                setTemplateContent("");
                setSendError("");
                setPreviewOwingKey("");
                setSelectedTemplate(templateId);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={statusLoading ? "Loading templates…" : !templates.length ? "No SMS templates available" : "Select a template"} />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {templateError && (
              <p className="text-sm text-destructive">{templateError}</p>
            )}
            {!templates.length && !templateError && !statusLoading && !statusError && (
              <p className="text-sm text-muted-foreground">
                No owing SMS templates have been created yet.
              </p>
            )}
            {selectedTemplate && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium">Preview</h3>
                {selectedOwings.length > 0 && (
                  <Select
                    disabled={isSending}
                    value={previewOwing?.row_key ?? ""}
                    onValueChange={setPreviewOwingKey}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a student to preview" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedOwings.map((owing) => (
                        <SelectItem key={owing.row_key} value={owing.row_key}>
                          {owing.student_name} · {owing.term_label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <div className="min-h-20 whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm">
                  {templateLoading
                    ? "Loading preview…"
                    : preview || "This template is empty."}
                </div>
                <p className="text-xs text-muted-foreground">
                  {previewOwing
                    ? `Preview uses ${previewOwing.student_name}’s owing details.`
                    : "Select an owing to preview tag values."}
                </p>
                {!templateLoading && usedVariables.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <h4 className="font-medium">Tag values</h4>
                    {usedVariables.map((variable) => (
                      <div
                        key={variable}
                        className="flex justify-between gap-3 border-b py-1 last:border-0"
                      >
                        <code className="break-all">{variable}</code>
                        <span className="text-right">
                          {previewValues[variable] ?? "No owing value"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {!statusLoading && !statusError && <PreviousSms entries={previousSms} />}
            {sendBlockers.length > 0 && (
              <div className="space-y-1 text-sm text-destructive" role="alert">
                <p>Resolve these details before sending:</p>
                <ul className="list-disc pl-5">
                  {sendBlockers.map((blocker) => (
                    <li key={blocker}>{blocker}</li>
                  ))}
                </ul>
              </div>
            )}
            {sendError && (
              <p className="text-sm text-destructive" role="alert">
                {sendError}
              </p>
            )}
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              Please double-check the Enrolment fee for the subjects if your
              selected message includes the Fee to ensure the details are
              correct.
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={isSending}
              onClick={() => setSendDialogOpen(false)}
            >
              Close
            </Button>
            <Button
              onClick={sendMessages}
              disabled={
                isSending ||
                templateLoading ||
                Boolean(templateError) ||
                !selectedTemplate ||
                !templateContent.trim() ||
                !pendingTargets.length ||
                sendBlockers.length > 0
              }
            >
              {isSending && <Loader2 className="mr-2 size-4 animate-spin" />}
              {isSending ? "Sending…" : `${mockSend ? "Simulate" : "Send"} ${pendingTargets.length} ${pendingTargets.length === 1 ? "message" : "messages"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
