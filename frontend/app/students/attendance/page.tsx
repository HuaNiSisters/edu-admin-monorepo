"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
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
import { X } from "lucide-react";
import AttendanceFilteredResults from "./_components/attendance-filtered-results";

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
      const now = new Date();
      const term = termData.find((item) => new Date(item.start_date) <= now && now <= new Date(item.end_date)) ?? termData[0];
      setFilters((current) => ({ ...current, tutor: isTutor && resolvedTutorName ? [resolvedTutorName] : current.tutor, termId: term?.term_id ?? "" }));
    });
  }, [isTutor, run, userId]);

  const dayOptions = DAY_ORDER.filter((day) => classes.some((item) => item.day_of_week === day));
  const gradeOptions = useMemo(() => [...new Set(classes.map((item) => String(item.grade)).filter((grade) => grade !== "null" && grade !== "undefined"))].sort((a, b) => Number(a) - Number(b)), [classes]);
  const subjectOptions = useMemo(() => [...new Set(classes.map((item) => item.subject_name).filter((value): value is string => Boolean(value)))].sort(), [classes]);
  const locationOptions = useMemo(() => [...new Set(classes.map((item) => item.location).filter((value): value is string => Boolean(value)))].sort(), [classes]);
  const tutorOptions = useMemo(() => [...new Set(classes.map((item) => item.tutor).filter((value): value is string => Boolean(value)))].sort(), [classes]);

  const updateMulti = useCallback((key: "days" | "grades" | "subjects" | "locations" | "tutor", value: string[]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  }, []);
  const canApply = filters.days.length > 0 && filters.grades.length > 0 && filters.subjects.length > 0 && Boolean(filters.startTime) && filters.locations.length > 0 && filters.tutor.length > 0 && Boolean(filters.termId) && (!isTutor || Boolean(tutorName));
  const setSelected = (key: "days" | "grades" | "subjects" | "locations" | "tutor", selected: string[]) => updateMulti(key, selected);
  const clearFilters = () => setFilters((current) => ({ ...current, days: [], grades: [], subjects: [], startTime: "", locations: [], tutor: isTutor && tutorName ? [tutorName] : [] }));

  const filterComponent = (key: "days" | "grades" | "subjects" | "locations" | "tutor", filterValue: string, title: string, options: string[], locked = false) => (
      <FilterContent disabled={locked} filterValue={filterValue} filterName={title} placeholderName={title} options={options} columnFilters={filters[key].length ? [{ id: filterValue, value: filters[key] }] : []} setColumnFilters={(next) => {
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
        <div className="flex flex-wrap items-center gap-2">
          {filterComponent("days", "days", "Days", dayOptions)}
          {filterComponent("grades", "grades", "Grades", gradeOptions)}
          {filterComponent("subjects", "subjects", "Subjects", subjectOptions)}
          <label className="flex items-center gap-2 text-sm text-muted-foreground">Start Time<Input type="time" step="60" className="w-[150px]" value={filters.startTime} onChange={(event) => setFilters((current) => ({ ...current, startTime: event.target.value }))} /></label>
          {filterComponent("locations", "locations", "Locations", locationOptions)}
          {filterComponent("tutor", "tutor", "Tutor", isTutor && tutorName ? [tutorName] : tutorOptions, isTutor)}
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Term
            <select className="h-9 rounded-md border bg-background px-3 text-sm text-foreground" value={filters.termId} onChange={(event) => setFilters((current) => ({ ...current, termId: event.target.value }))}>
              <option value="">Select term</option>
              {terms.map((term) => <option key={term.term_id} value={term.term_id}>Term {term.name} {term.year}</option>)}
            </select>
          </label>
          <Button disabled={!canApply || isPending} onClick={() => setAppliedFilters({ ...filters, tutor: [...filters.tutor] })}>Apply Filter</Button>
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={clearFilters}><X className="size-3.5" />Clear filters</Button>
        </div>
        {!canApply && <p className="text-sm text-muted-foreground">Choose days, grades, subjects, start time, locations, tutor, and term to view attendance.</p>}
        {appliedFilters && <AttendanceFilteredResults classes={classes} terms={terms} filters={appliedFilters} />}
      </div>
    </Suspense>
  );
};

export default AttendancePage;
