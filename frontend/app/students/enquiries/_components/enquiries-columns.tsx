"use client";

import { ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Enquiry } from "@/lib/api/types/enquiry";
import { Checkbox } from "@/components/ui/checkbox";
import { formatPhoneNumber } from "@/utils/phone-utils";
import { cn } from "@/lib/utils";

function column(
  key: keyof Enquiry,
  label: string,
  size: number,
  options: Partial<ColumnDef<Enquiry>> = {},
): ColumnDef<Enquiry> {
  return {
    accessorKey: key,
    size,
    header: ({ column }) => {
      const sorted = column.getIsSorted();
      const Icon =
        sorted === "asc"
          ? ArrowUp
          : sorted === "desc"
            ? ArrowDown
            : ArrowUpDown;
      return (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 gap-2"
          onClick={column.getToggleSortingHandler()}
          aria-label={`Sort by ${label}${sorted ? `, currently ${sorted === "asc" ? "ascending" : "descending"}` : ""}`}
        >
          {label}
          <Icon className="size-3.5" />
        </Button>
      );
    },
    cell: ({ getValue }) => (
      <div
        className="whitespace-normal break-words"
        style={{ minWidth: size - 24, maxWidth: size }}
      >
        {String(getValue() ?? "—") || "—"}
      </div>
    ),
    ...options,
  };
}

export function createEnquiryColumns({
  selectedIds,
  onSelectionChange,
}: {
  selectedIds: Set<string>;
  onSelectionChange: (id: string, selected: boolean) => void;
}): ColumnDef<Enquiry>[] {
  return [
  {
    id: "select",
    size: 48,
    header: () => <span className="sr-only">Select enquiry</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <Checkbox
        checked={selectedIds.has(row.original.enquiry_id)}
        onCheckedChange={checked => onSelectionChange(row.original.enquiry_id, checked === true)}
        aria-label={`Select enquiry for ${row.original.first_name} ${row.original.surname}`}
      />
    ),
  },
  {
    id: "expand",
    size: 44,
    header: () => <span className="sr-only">Details</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={row.getToggleExpandedHandler()}
        aria-expanded={row.getIsExpanded()}
        aria-controls={row.getIsExpanded() ? `enquiry-details-${row.original.enquiry_id}` : undefined}
        aria-label={`${row.getIsExpanded() ? "Collapse" : "Expand"} details for ${row.original.first_name} ${row.original.surname}`}
      >
        <ChevronRight className={cn("size-4 transition-transform", row.getIsExpanded() && "rotate-90")} />
      </Button>
    ),
  },
  column("first_name", "Student", 180, {
    sortingFn: (a, b) =>
      a.original.first_name.localeCompare(b.original.first_name) ||
      a.original.surname.localeCompare(b.original.surname),
    cell: ({ row }) => (
      <div>
        <div className="font-medium">{row.original.first_name} {row.original.surname}</div>
        <div className="text-xs text-muted-foreground">Year {row.original.grade}</div>
      </div>
    ),
  }),
  column("parent_name", "Parent contact", 200, {
    cell: ({ row }) => (
      <div className="text-sm">
        {row.original.parent_name && <div className="font-medium">{row.original.parent_name}</div>}
        <div>{formatPhoneNumber(row.original.parent_phone_number) || "—"}</div>
        {row.original.parent_2_phone_number && (
          <div className="text-xs text-muted-foreground">
            Parent 2: {formatPhoneNumber(row.original.parent_2_phone_number)}
          </div>
        )}
      </div>
    ),
  }),
  column("subject_selection", "Subjects", 200, {
    sortingFn: (a, b) => a.original.subject_selection.join(", ").localeCompare(b.original.subject_selection.join(", ")),
    cell: ({ row }) => (
      <div className="max-w-[220px] whitespace-normal">
        {row.original.subject_selection.join(", ") || "—"}
      </div>
    ),
  }),
  column("preferred_campus", "Campus", 160),
  {
    id: "actions",
    size: 64,
    header: () => <span className="sr-only">Edit enquiry</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <Button
        variant="ghost"
        size="sm"
        className="size-8 p-0"
        aria-label={`Edit enquiry for ${row.original.first_name} ${row.original.surname}`}
        asChild
      >
        <Link href={`/enquiry/${row.original.enquiry_id}`}>
          <Pencil className="size-3.5" />
        </Link>
      </Button>
    ),
  },
  ];
}
