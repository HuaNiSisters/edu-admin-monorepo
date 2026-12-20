"use client";

import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { StudentAttendanceRow } from "@/lib/api/types/class";
import { formatPhoneNumber } from "@/utils/phone-utils";

type Props = Pick<StudentAttendanceRow, "firstName" | "lastName" | "studentMobile" | "parents" | "school">;

export default function AttendanceStudentDetails({ firstName, lastName, studentMobile, parents, school }: Props) {
  const name = `${firstName} ${lastName}`.trim();
  const details = [
    ["Student Mobile", formatPhoneNumber(studentMobile) || "—"],
    ["Parents", parents.map((parent) => `${parent.firstName} ${parent.lastName}`.trim() || "—").join(", ") || "—"],
    ["Parents Mobile", parents.map((parent) => formatPhoneNumber(parent.mobile) || "—").join(", ") || "—"],
    ["School", school || "—"],
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`View details for ${name}`}
          title={`View details for ${name}`}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info className="size-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align="start" aria-label={`Details for ${name}`} className="w-72 max-w-[calc(100vw-2rem)]">
        <PopoverTitle className="mb-2 font-semibold">{name}</PopoverTitle>
        <dl className="space-y-1.5 text-sm">
          {details.map(([label, value]) => (
            <div key={label} className="break-words">
              <dt className="inline font-semibold">{label}: </dt>
              <dd className="inline">{value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
