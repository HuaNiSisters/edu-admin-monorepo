"use client";

import { useEffect, useMemo, useState } from "react";
import { ColumnFiltersState } from "@tanstack/react-table";
import { StudentOwing } from "@/lib/api/types/owing";
import FilterContent from "@/components/filter-content";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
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
import { formatPhoneNumber, toSmsPhoneNumber } from "@/utils/phone-utils";
import { toast } from "sonner";
import { createOwingSpreadsheetPdf } from "@/lib/utils/owing-spreadsheet-pdf";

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

function groupOwings(owings: StudentOwing[]): StudentOwingRow[] {
  const groups = new Map<string, StudentOwing[]>();
  for (const owing of owings) {
    const key = JSON.stringify([owing.student_id, owing.term_id]);
    groups.set(key, [...(groups.get(key) ?? []), owing]);
  }

  return [...groups.entries()].map(([rowKey, enrolments]) => {
    const firstOwing = enrolments[0]!;
    const classSummaries = enrolments.map((owing) => {
      const tutor = owing.tutor ? ` (${owing.tutor})` : "";
      return `Y${owing.grade} ${owing.subject_name} ${owing.start_time}${tutor}`;
    });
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
      amount_before_discount: enrolments.reduce(
        (total, owing) => total + owing.amount_before_discount,
        0,
      ),
      discount_amount: firstOwing.discount_amount,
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

function matchesOwingFilters(
  owing: StudentOwingRow,
  filters: ColumnFiltersState,
) {
  return filters.every(({ id, value }) => {
    if (id === "student_name") {
      return owing.student_name.toLowerCase().includes(String(value).toLowerCase());
    }
    if (id === "start_time") {
      return owing.enrolments.some((row) => row.start_time.startsWith(String(value)));
    }
    const selected = Array.isArray(value) ? value.map(String) : [];
    if (!selected.length) return true;
    if (id === "term_label") return selected.includes(owing.term_label);
    if (id === "grade") return owing.enrolments.some((row) => selected.includes(String(row.grade)));
    if (id === "subject_name") return owing.enrolments.some((row) => selected.includes(row.subject_name));
    if (id === "class_day") return owing.enrolments.some((row) => selected.includes(row.day_of_week));
    if (id === "tutor") return owing.enrolments.some((row) => selected.includes(row.tutor));
    if (id === "location") return owing.enrolments.some((row) => selected.includes(formatValuesRemoveUnderscores(row.location)));
    if (id === "sent_templates") return selected.some((templateId) => owing.sent_templates.includes(templateId));
    return true;
  });
}

export default function OwingsList({ owings }: { owings: StudentOwing[] }) {
  const router = useRouter();
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [templates, setTemplates] = useState<SMSTemplateSummary[]>([]);
  const [templateContent, setTemplateContent] = useState("");
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [sendError, setSendError] = useState("");
  const [previewRecipientIndex, setPreviewRecipientIndex] = useState(0);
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
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [reloadStatus, setReloadStatus] = useState(0);
  const owingRows = useMemo(() => groupOwings(owings), [owings]);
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
  const allSelected =
    owingsWithStatus.length > 0 && selectedIds.size === owingsWithStatus.length;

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
              ? new Set(owingsWithStatus.map((owing) => owing.row_key))
              : new Set(),
          );
        },
        templates,
        statusLoading,
        statusError,
      }),
    [allSelected, owingsWithStatus, selectedIds, templates, statusLoading, statusError],
  );

  const termOptions = useMemo(
    () => [...new Set(owingRows.map((owing) => owing.term_label))].sort(),
    [owingRows],
  );
  const gradeOptions = useMemo(
    () =>
      [...new Set(owings.map((owing) => String(owing.grade)))].sort(
        (a, b) => Number(a) - Number(b),
      ),
    [owings],
  );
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
    () => [...new Set(owings.map(({ tutor }) => tutor).filter(Boolean))].sort(),
    [owings],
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
        setOwingSmsSends(sends);
        setSelectedTemplate((current) =>
          owingTemplates.some(({ id }) => id === current)
            ? current
            : (owingTemplates[0]?.id ?? ""),
        );
      })
      .catch(() => {
        if (!cancelled)
          setStatusError("Unable to load SMS templates and sent status.");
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
      .catch(() => {
        if (!cancelled) setTemplateError("Unable to load this SMS template.");
      })
      .finally(() => {
        if (!cancelled) setTemplateLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTemplate, sendDialogOpen]);

  const previewOwing =
    owingsWithStatus.find(({ row_key }) => selectedIds.has(row_key)) ??
    owingsWithStatus[0];
  const previewRecipients = previewOwing
    ? getOwingRecipients(previewOwing)
    : [];
  const previewRecipient =
    previewRecipients[previewRecipientIndex] ?? previewRecipients[0];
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
  const selectedOwings = owingsWithStatus.filter(({ row_key }) =>
    selectedIds.has(row_key),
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

  async function downloadOwingSpreadsheet() {
    setIsPrinting(true);
    try {
      const reportRows = owingsWithStatus
        .filter((owing) => matchesOwingFilters(owing, columnFilters))
        .map((owing) => ({
          ...owing,
          sent: owing.sent_templates.length > 0,
        }));
      if (!reportRows.length) {
        toast.info("There are no owing rows to print.");
        return;
      }
      const bytes = await createOwingSpreadsheetPdf(reportRows);
      const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `owings-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("Unable to create the owing spreadsheet PDF.");
    } finally {
      setIsPrinting(false);
    }
  }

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
    for (const target of pendingTargets) {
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
      } catch {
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
        `${failed.length} ${failed.length === 1 ? "message failed" : "messages failed"} to send. Only those recipients will be retried.`,
      );
      setSelectedIds(new Set(failed.map(({ owing }) => owing.row_key)));
    } else {
      setSelectedIds(new Set());
      setSendDialogOpen(false);
    }
    setIsSending(false);
  }

  return (
    <div className="space-y-3">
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
      <div className="flex flex-wrap items-center gap-2">
        <FilterContent
          filterValue="term_label"
          filterName="Terms"
          placeholderName="Term"
          options={termOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          filterValue="grade"
          filterName="Grades"
          placeholderName="Grade"
          options={gradeOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          filterValue="subject_name"
          filterName="Subjects"
          placeholderName="Subject"
          options={subjectOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          filterValue="class_day"
          filterName="Days"
          placeholderName="Day"
          options={classDayOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Start Time</span>
          <Input
            type="time"
            step="60"
            className="w-[160px]"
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
        <FilterContent
          filterValue="tutor"
          filterName="Tutors"
          placeholderName="Tutor"
          options={tutorOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          filterValue="location"
          filterName="Locations"
          placeholderName="Location"
          options={locationOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <Input
          className="h-9 w-[220px]"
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
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            onClick={() => setColumnFilters([])}
          >
            <X className="size-3.5" /> Clear filters
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="outline"
          disabled={isPrinting}
          onClick={downloadOwingSpreadsheet}
        >
          <Printer aria-hidden="true" />
          {isPrinting ? "Creating PDF…" : "Print"}
        </Button>
        <div className="flex items-center gap-3">
          <div className="text-sm text-muted-foreground" aria-live="polite">
            {selectedIds.size} selected
          </div>
          <Button
            disabled={statusLoading || Boolean(statusError)}
            onClick={() => setSendDialogOpen(true)}
          >
            Send message
          </Button>
        </div>
      </div>
      <DataTable
        columns={columns}
        data={owingsWithStatus}
        onRowClick={(row) => router.replace(`/student/${row.student_id}`)}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        columnVisibility={{
          grade: false,
          subject_name: false,
          location: false,
          class_day: false,
          start_time: false,
          tutor: false,
          [OWING_SENT_FILTER_ID]: false,
        }}
      />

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
              disabled={isSending}
              value={selectedTemplate}
              onValueChange={(templateId) => {
                setTemplateContent("");
                setSendError("");
                setPreviewRecipientIndex(0);
                setSelectedTemplate(templateId);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a template" />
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
            {!templates.length && !templateError && (
              <p className="text-sm text-muted-foreground">
                No SMS templates available.
              </p>
            )}
            {selectedTemplate && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium">Preview</h3>
                {previewRecipients.length > 1 && (
                  <Select
                    disabled={isSending}
                    value={String(previewRecipients.indexOf(previewRecipient))}
                    onValueChange={(index) =>
                      setPreviewRecipientIndex(Number(index))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Preview recipient" />
                    </SelectTrigger>
                    <SelectContent>
                      {previewRecipients.map((recipient, index) => (
                        <SelectItem key={index} value={String(index)}>
                          {recipient.label} (
                          {formatPhoneNumber(recipient.phone) || "No mobile"})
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
                    ? `Preview uses ${previewOwing.student_name}’s owing details for ${previewRecipient.label}.`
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
            <p className="text-sm text-muted-foreground">
              Send to the student and each parent for the{" "}
              {selectedOwings.length} selected owings ({pendingTargets.length}{" "}
              {pendingTargets.length === 1 ? "message" : "messages"}).
            </p>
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
              {isSending ? "Sending…" : mockSend ? "Simulate send" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
