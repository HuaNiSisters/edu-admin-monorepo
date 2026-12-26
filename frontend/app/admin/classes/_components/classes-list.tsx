"use client";

import { useMemo, useState } from "react";
import { ColumnFiltersState } from "@tanstack/react-table";
import { ClassTimeWithSubjectAndTutor, EmployeeInfo } from "@/lib/api/types";
import { getTutorFilterOptions } from "@/utils/tutor-filter-options";
import { createClassColumns } from "./classes-columns";
import FilterContent from "@/components/filter-content";
import { FilterRow } from "@/components/filter-row";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/data-table";

const DAY_ORDER = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

interface ClassesListProps {
  classes: ClassTimeWithSubjectAndTutor[];
  tutors?: EmployeeInfo[];
  onEdit?: (classTime: ClassTimeWithSubjectAndTutor) => void; // make optional
  onDelete?: (classTime: ClassTimeWithSubjectAndTutor) => void;
  isTutor?: boolean;
  tutorName?: string | null;
}

const ClassesList = ({
  classes,
  tutors = [],
  onEdit,
  onDelete,
  isTutor = false,
  tutorName,
}: ClassesListProps) => {
  const router = useRouter();
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([
    { id: "active", value: ["Active"] },
  ]);

  const columns = useMemo(
    () => createClassColumns(onEdit, onDelete),
    [onEdit, onDelete],
  );

  const subjectOptions = useMemo(
    () =>
      [
        ...new Set(classes.map((c) => c.subject_name).filter(Boolean)),
      ].sort() as string[],
    [classes],
  );

  const gradeOptions = useMemo(
    () =>
      [
        ...new Set(
          classes.map((c) => String(c.grade)).filter((g) => g !== "null"),
        ),
      ].sort((a, b) => Number(a) - Number(b)),
    [classes],
  );

  const dayOptions = DAY_ORDER.filter((d) =>
    classes.some((c) => c.day_of_week === d),
  );

  const locationOptions = useMemo(
    () =>
      [
        ...new Set(
          classes
            .map((c) => formatValuesRemoveUnderscores(c.location ?? ""))
            .filter(Boolean),
        ),
      ].sort() as string[],
    [classes],
  );

  // Derive which status labels actually exist in the data.
  const statusOptions = useMemo(() => {
    const hasActive = classes.some((c) => c.active === true);
    const hasInactive = classes.some((c) => c.active === false);
    const options: string[] = [];
    if (hasActive) options.push("Active");
    if (hasInactive) options.push("Inactive");
    return options;
  }, [classes]);

  const tutorOptions = useMemo(
    () => getTutorFilterOptions(classes.map((c) => c.tutor), tutors),
    [classes, tutors],
  );

  const hasActiveFilters = columnFilters.length > 0;

  const onClickRow = (classId: string) => {
    router.push(`/admin/classes/attendance/${classId}`);
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <FilterRow primary>
        <FilterContent
          searchable
          filterValue="day_of_week"
          filterName="Days"
          placeholderName="Day"
          options={dayOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />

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

        <div className="flex flex-col gap-1">
          <span className="sr-only">Start Time</span>
          <Input
            type="time" aria-label="Start Time"
            step="60"
            className="w-full"
            value={
              (columnFilters.find((f) => f.id === "start_time")
                ?.value as string) ?? ""
            }
            onChange={(e) => {
              const value = e.target.value;
              setColumnFilters((prev) => {
                const otherFilters = prev.filter((f) => f.id !== "start_time");
                if (!value) return otherFilters;
                return [...otherFilters, { id: "start_time", value }];
              });
            }}
          />
        </div>
        </FilterRow>
        <FilterRow>

        <FilterContent
          searchable
          filterValue="location"
          filterName="Locations"
          placeholderName="Location"
          options={locationOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />

        {isTutor ? (
          <Button
            variant="outline"
            size="sm"
            className="h-auto py-1.5"
            disabled
          >
            Tutor: {tutorName ?? "Profile unavailable"}
          </Button>
        ) : (
          <FilterContent
            filterValue="tutor"
            searchable
            filterName="Tutor"
            placeholderName="Tutor"
            options={tutorOptions}
            columnFilters={columnFilters}
            setColumnFilters={setColumnFilters}
          />
        )}

        <FilterContent
          filterValue="active"
          filterName="Status"
          placeholderName="Status"
          triggerClassName="justify-start text-left [&>svg]:ml-auto hover:bg-muted hover:text-foreground hover:[&>span]:text-foreground dark:text-foreground dark:hover:bg-muted dark:hover:text-white dark:hover:[&>span]:text-white dark:data-[state=open]:text-white"
          options={statusOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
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
            <X className="size-3.5" />
            Clear filters
          </Button>
          </div>
        )}
      </div>

      <DataTable
        columns={columns}
        data={
          isTutor && tutorName
            ? classes.filter((item) => item.tutor === tutorName)
            : isTutor
              ? []
              : classes
        }
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters}
        onRowClick={(row: ClassTimeWithSubjectAndTutor) =>
          onClickRow(row.class_id)
        }
      />
    </div>
  );
};

export default ClassesList;
