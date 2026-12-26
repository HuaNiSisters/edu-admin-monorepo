"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { useAsync } from "@/hooks/use-async";
import { classService, termService } from "@/lib/services";
import { ClassTimeWithSubjectAndTutor, Term } from "@/lib/api/types";
import { LoadingBar } from "@/components/loading-bar";
import { useAuth } from "@/hooks/use-auth";
import { UserRole } from "@/core/userRoles/types";
import { createClient } from "@/lib/api/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import FilterContent from "@/components/filter-content";
import { FilterRow } from "@/components/filter-row";
import { X } from "lucide-react";
import AttendanceFilteredResults from "./_components/attendance-filtered-results";
import { getDefaultAttendanceTerm } from "@/utils/attendance-term";
import { useTeachingTutors } from "@/hooks/use-teaching-tutors";
import { getTutorFilterOptions } from "@/utils/tutor-filter-options";

const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type Filters = {
  days: string[];
  grades: string[];
  subjects: string[];
  startTime: string;
  locations: string[];
  tutor: string[];
  termId: string;
};

const AttendancePage = () => {
  const { run, isPending } = useAsync();
  const { currentUser } = useAuth();
  const isTutor = currentUser?.app_metadata?.role === UserRole.Tutor;
  const userId = currentUser?.id;
  const teachingTutors = useTeachingTutors(currentUser?.app_metadata?.role);
  const [classes, setClasses] = useState<ClassTimeWithSubjectAndTutor[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [tutorName, setTutorName] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({ days: [], grades: [], subjects: [], startTime: "", locations: [], tutor: [], termId: "" });
  const [appliedFilters, setAppliedFilters] = useState<Filters | null>(null);

  useEffect(() => {
    run(async () => {
      const [classData, termData] = await Promise.all([classService.getClassTimesAsync(), termService.getTermsAsync()]);
      let resolvedTutorName: string | null = null;
      if (isTutor && userId) {
        const { data, error } = await createClient().from("Tutor").select("first_name, last_name").eq("auth_user_id", userId).maybeSingle();
        if (error) throw new Error(`Failed to load tutor profile: ${error.message}`);
        resolvedTutorName = data ? `${data.first_name} ${data.last_name}`.trim() : null;
      }
      setClasses(classData);
      setTerms(termData);
      setTutorName(resolvedTutorName);
      const term = getDefaultAttendanceTerm(termData);
      setFilters((current) => ({ ...current, tutor: isTutor && resolvedTutorName ? [resolvedTutorName] : current.tutor, termId: term?.term_id ?? "" }));
    });
  }, [isTutor, run, userId]);

  const dayOptions = DAY_ORDER.filter((day) => classes.some((item) => item.day_of_week === day));
  const gradeOptions = useMemo(() => [...new Set(classes.map((item) => String(item.grade)).filter((grade) => grade !== "null" && grade !== "undefined"))].sort((a, b) => Number(a) - Number(b)), [classes]);
  const subjectOptions = useMemo(() => [...new Set(classes.map((item) => item.subject_name).filter((value): value is string => Boolean(value)))].sort(), [classes]);
  const locationOptions = useMemo(() => [...new Set(classes.map((item) => item.location).filter((value): value is string => Boolean(value)))].sort(), [classes]);
  const tutorOptions = useMemo(() => getTutorFilterOptions(classes.map((item) => item.tutor), teachingTutors), [classes, teachingTutors]);
  const termOptions = useMemo(() => terms.map((term) => `Term ${term.name} ${term.year}`), [terms]);

  const updateMulti = useCallback((key: "days" | "grades" | "subjects" | "locations" | "tutor", value: string[]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  }, []);
  const canApply = filters.grades.length > 0 && filters.subjects.length > 0 && (!isTutor || Boolean(tutorName));
  const setSelected = (key: "days" | "grades" | "subjects" | "locations" | "tutor", selected: string[]) => updateMulti(key, selected);
  const selectedTermLabel = terms.find((term) => term.term_id === filters.termId);
  const setTermFilter: React.Dispatch<React.SetStateAction<ColumnFiltersState>> = (next) => {
    const currentFilters = selectedTermLabel ? [{ id: "term_id", value: [`Term ${selectedTermLabel.name} ${selectedTermLabel.year}`] }] : [];
    const nextFilters = typeof next === "function" ? next(currentFilters) : next;
    const selected = (nextFilters.find((filter) => filter.id === "term_id")?.value as string[] | undefined) ?? [];
    const selectedTerm = terms.find((term) => `Term ${term.name} ${term.year}` === selected[selected.length - 1]);
    setFilters((current) => ({ ...current, termId: selectedTerm?.term_id ?? "" }));
  };
  const clearFilters = () => setFilters((current) => ({ ...current, days: [], grades: [], subjects: [], startTime: "", locations: [], tutor: isTutor && tutorName ? [tutorName] : [] }));

  const filterComponent = (key: "days" | "grades" | "subjects" | "locations" | "tutor", filterValue: string, title: string, options: string[], locked = false, required = false) => (
      <FilterContent searchable={["tutor", "days", "grades", "subjects", "locations"].includes(key)} disabled={locked} required={required} filterValue={filterValue} filterName={title} placeholderName={({ days: "Day", grades: "Grade", subjects: "Subject", locations: "Location", tutor: "Tutor" })[key]} options={options} columnFilters={filters[key].length ? [{ id: filterValue, value: filters[key] }] : []} setColumnFilters={(next) => {
        if (locked) return;
        const nextFilters = typeof next === "function" ? next(filters[key].length ? [{ id: filterValue, value: filters[key] }] : []) : next;
        setSelected(key, (nextFilters.find((item) => item.id === filterValue)?.value as string[]) ?? []);
      }} />
  );

  return (
    <Suspense fallback={<span>Loading attendance...</span>}>
      <div className="space-y-4">
        <LoadingBar isLoading={isPending} />
        <h1 className="text-2xl font-bold">Attendance</h1>
        <FilterRow primary>
          {filterComponent("days", "days", "Days", dayOptions)}
          {filterComponent("grades", "grades", "Grades", gradeOptions, false, true)}
          {filterComponent("subjects", "subjects", "Subjects", subjectOptions, false, true)}
          <label className="flex flex-col gap-1"><span className="sr-only">Start Time</span><Input type="time" step="60" className="w-full" value={filters.startTime} onChange={(event) => setFilters((current) => ({ ...current, startTime: event.target.value }))} /></label>
        </FilterRow>
        <FilterRow>
          <FilterContent searchable
            filterValue="term_id"
            filterName="Terms"
            placeholderName="Term"
            options={termOptions}
            columnFilters={selectedTermLabel ? [{ id: "term_id", value: [`Term ${selectedTermLabel.name} ${selectedTermLabel.year}`] }] : []}
            setColumnFilters={setTermFilter}
          />
          {filterComponent("locations", "locations", "Locations", locationOptions)}
          {filterComponent("tutor", "tutor", "Tutor", isTutor && tutorName ? [tutorName] : tutorOptions, isTutor)}
        </FilterRow>
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={!canApply || isPending} onClick={() => setAppliedFilters({ ...filters, tutor: [...filters.tutor] })}>Apply Filter</Button>
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={clearFilters}><X className="size-3.5" />Clear filters</Button>
        </div>
        {!canApply && <p className="text-sm text-muted-foreground">Choose a grade and subject to view attendance.</p>}
        {appliedFilters && <AttendanceFilteredResults classes={classes} terms={terms} filters={appliedFilters} />}
      </div>
    </Suspense>
  );
};

export default AttendancePage;
