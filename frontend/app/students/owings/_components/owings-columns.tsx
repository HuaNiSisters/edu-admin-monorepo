import type { SMSTemplateSummary } from "@/lib/api/types/sms";
import { ColumnDef } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, X } from "lucide-react";
import { StudentOwing } from "@/lib/api/types/owing";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { formatPhoneNumber } from "@/utils/phone-utils";

const currency = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const sentAtDateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Australia/Sydney",
});
const sentAtTimeFormatter = new Intl.DateTimeFormat("en-AU", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Australia/Sydney",
});

export const OWING_SENT_FILTER_ID = "sent_templates";

export type StudentOwingRow = StudentOwing & {
  row_key: string;
  enrolments: StudentOwing[];
  class_summaries: string[];
  last_sent_at_by_template: Record<string, string>;
};

type OwingColumnOptions = {
  selectedIds: Set<string>;
  onToggleSelected: (rowKey: string, selected: boolean) => void;
  onToggleAll: (rowKeys: string[], selected: boolean) => void;
  templates: SMSTemplateSummary[];
  statusLoading: boolean;
  statusError: string;
  showInvoiceStatus: boolean;
  invoiceSentAt: Record<string, string>;
  invoiceHistoryLoading: boolean;
  invoiceHistoryError: boolean;
};

export const createOwingColumns = ({
  selectedIds,
  onToggleSelected,
  onToggleAll,
  templates,
  statusLoading,
  statusError,
  showInvoiceStatus,
  invoiceSentAt,
  invoiceHistoryLoading,
  invoiceHistoryError,
}: OwingColumnOptions): ColumnDef<StudentOwingRow>[] => [
  {
    id: "select",
    size: 40,
    header: ({ table }) => {
      const keys = table.getFilteredRowModel().rows.map((row) => row.original.row_key);
      const selectedCount = keys.filter((key) => selectedIds.has(key)).length;
      return (
        <Checkbox
          aria-label="Select all filtered students"
          disabled={!keys.length}
          checked={selectedCount === 0 ? false : selectedCount === keys.length ? true : "indeterminate"}
          onCheckedChange={(checked) => onToggleAll(keys, checked === true)}
        />
      );
    },
    cell: ({ row }) => (
      <div onClick={(event) => event.stopPropagation()}>
        <Checkbox
          aria-label={`Select ${row.original.student_name}`}
          checked={selectedIds.has(row.original.row_key)}
          onCheckedChange={(checked) =>
            onToggleSelected(row.original.row_key, checked === true)
          }
        />
      </div>
    ),
  },
  {
    id: "sent",
    header: "Sent",
    size: 210,
    cell: ({ row }) => {
      const sent = new Set(row.original.sent_templates);
      const invoiceDate = invoiceSentAt[row.original.row_key];
      return (
        <div className="space-y-2 whitespace-normal">
          {showInvoiceStatus && <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-medium">Invoice</span>
              {invoiceHistoryLoading ? <span className="text-xs text-muted-foreground">Loading…</span> :
                invoiceHistoryError ? <span className="text-xs text-destructive">Status unavailable</span> :
                invoiceDate ? <Check className="size-4 shrink-0 text-green-600" aria-label="Sent" /> :
                <X className="size-4 shrink-0 text-red-600" aria-label="Not sent" />}
            </div>
            {invoiceDate && !invoiceHistoryError && <div className="text-xs text-muted-foreground">
              Last sent on {sentAtDateFormatter.format(new Date(invoiceDate))}{" "}
              {sentAtTimeFormatter.format(new Date(invoiceDate))}
            </div>}
          </div>}
          {statusError && <span className="text-sm text-destructive">SMS status unavailable</span>}
          {statusLoading && <span className="text-sm text-muted-foreground">Loading SMS…</span>}
          {!statusLoading && !statusError && !templates.length && <span className="text-sm text-muted-foreground">No SMS templates</span>}
          {!statusLoading && !statusError && templates.map((template) => (
            <div key={template.id}>
              <div className="flex items-center justify-start gap-2">
                <span className="text-base font-medium">{template.name}</span>
                {sent.has(template.id) ? (
                  <Check
                    className="size-4 shrink-0 text-green-600"
                    aria-label="Sent"
                  />
                ) : (
                  <X
                    className="size-4 shrink-0 text-red-600"
                    aria-label="Not sent"
                  />
                )}
              </div>
              {row.original.last_sent_at_by_template[template.id] && (
                <div className="text-xs text-muted-foreground">
                  Last sent on{" "}
                  {sentAtDateFormatter.format(
                    new Date(row.original.last_sent_at_by_template[template.id]),
                  )}{" "}
                  {sentAtTimeFormatter.format(
                    new Date(row.original.last_sent_at_by_template[template.id]),
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    },
  },
  {
    accessorKey: "student_name",
    header: "Student",
    size: 160,
    filterFn: (row, columnId, value: string) =>
      String(row.getValue(columnId))
        .toLowerCase()
        .includes(value.toLowerCase()),
    cell: ({ row }) => (
      <div className="whitespace-normal">
        <div className="font-medium">{row.original.student_name}</div>
        <div className="text-xs text-muted-foreground">
          {formatPhoneNumber(row.original.student_mobile)}
        </div>
      </div>
    ),
  },
  {
    id: "parents",
    header: "Parents",
    size: 180,
    cell: ({ row }) => (
      <div className="space-y-1 whitespace-normal">
        {row.original.parents.length ? (
          row.original.parents.map((parent, index) => (
            <div key={`${parent.phone}-${index}`}>
              <div>{parent.name}</div>
              <div className="text-xs text-muted-foreground">
                {formatPhoneNumber(parent.phone)}
              </div>
            </div>
          ))
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "term_label",
    header: "Term",
    size: 100,
    filterFn: (row, _columnId, values: string[]) =>
      row.original.enrolments.some((owing) =>
        values.includes(owing.term_label),
      ),
  },
  {
    id: "class_day",
    accessorFn: (row) => row.enrolments.map(({ day_of_week }) => day_of_week),
    header: "Class Day",
    filterFn: (row, _columnId, values: string[]) =>
      row.original.enrolments.some((owing) => values.includes(owing.day_of_week)),
  },
  {
    id: "start_time",
    accessorFn: (row) => row.enrolments.map(({ start_time }) => start_time),
    header: "Class Start Time",
    filterFn: (row, _columnId, filterValue: string) =>
      !filterValue ||
      row.original.enrolments.some((owing) =>
        owing.start_time.startsWith(filterValue),
      ),
  },
  {
    id: "class",
    header: "Class",
    size: 200,
    cell: ({ row }) => (
      <div className="whitespace-pre-line">
        {row.original.class_summaries.join("\n\n")}
      </div>
    ),
  },
  {
    accessorKey: "tutor",
    header: "Tutor",
    cell: ({ row }) => row.original.tutor || "—",
    filterFn: (row, _columnId, values: string[]) =>
      row.original.enrolments.some((owing) => values.includes(owing.tutor)),
  },
  {
    id: OWING_SENT_FILTER_ID,
      accessorFn: (row: StudentOwingRow) => row.sent_templates,
    filterFn: "arrIncludesSome",
  },
  {
    accessorKey: "amount_outstanding",
    header: "Amount",
    size: 230,
    cell: ({ row }) => {
      const { breakdown } = row.original;
      const formatCents = (cents: number) => currency.format(cents / 100);
      const subjects = new Set(
        breakdown.classes.map(({ subject_name }) => {
          const name = subject_name.trim().toLowerCase();
          return name === "mathematics" ? "maths" : name;
        }),
      );
      if (subjects.size <= 1 && !breakdown.credit_cents && !breakdown.textbook_fee_cents) {
        return <span className="font-semibold">{formatCents(breakdown.balance_cents)}</span>;
      }
      return (
        <div className="space-y-1 whitespace-normal text-sm">
          {breakdown.classes.map((item, index) => (
            <div key={`${item.grade}-${item.subject_name}-${index}`}>
              Y{item.grade} {item.subject_name}: {formatCents(item.fee_cents)}
              {item.textbook_fee_cents > 0 && (
                <div className="text-xs text-muted-foreground">Includes {formatCents(item.textbook_fee_cents)} textbook</div>
              )}
            </div>
          ))}
          {breakdown.discount_cents > 0 && (
            <div>
              Discount: -{formatCents(breakdown.discount_cents)}
            </div>
          )}
          {breakdown.credit_cents > 0 && (
            <div>Lesson credits: -{formatCents(breakdown.credit_cents)}</div>
          )}
          {breakdown.paid_cents > 0 && (
            <div>Paid: -{formatCents(breakdown.paid_cents)}</div>
          )}
          <div className="border-t pt-1 text-base font-semibold">
            Total: {formatCents(breakdown.balance_cents)}
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "grade",
    header: "Grade",
    filterFn: (row, _columnId, values: string[]) =>
      row.original.enrolments.some((owing) =>
        values.includes(String(owing.grade)),
      ),
  },
  {
    accessorKey: "subject_name",
    header: "Subject",
    filterFn: (row, _columnId, values: string[]) =>
      row.original.enrolments.some((owing) =>
        values.includes(owing.subject_name),
      ),
  },
  {
    accessorKey: "location",
    header: "Location",
    filterFn: (row, _columnId, values: string[]) =>
      row.original.enrolments.some((owing) =>
        values.includes(formatValuesRemoveUnderscores(owing.location)),
      ),
  },
];
