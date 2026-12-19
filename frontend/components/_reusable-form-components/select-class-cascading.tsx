"use client";

import { useEffect, useId, useState } from "react";

import { ClassTimeWithSubjectAndTutor } from "@/lib/api/types";
import { classService } from "@/lib/services";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { TabSelect } from "./tab-select";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";

const isNonEmptyString = (value: string | null | undefined): value is string =>
  Boolean(value);

const toSelectValue = (value: string | number | null | undefined) =>
  value == null ? "" : String(value);

const dayOrder = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const compareGrades = (first: string, second: string) => {
  const firstNumber = Number(first);
  const secondNumber = Number(second);

  if (Number.isFinite(firstNumber) && Number.isFinite(secondNumber)) {
    return firstNumber - secondNumber;
  }

  return first.localeCompare(second, undefined, { numeric: true });
};

const compareClassesChronologically = (
  first: ClassTimeWithSubjectAndTutor,
  second: ClassTimeWithSubjectAndTutor,
) => {
  const firstDayIndex = dayOrder.indexOf(first.day_of_week.toLowerCase());
  const secondDayIndex = dayOrder.indexOf(second.day_of_week.toLowerCase());
  const firstDay = firstDayIndex === -1 ? dayOrder.length : firstDayIndex;
  const secondDay = secondDayIndex === -1 ? dayOrder.length : secondDayIndex;
  const dayDifference = firstDay - secondDay;

  if (dayDifference !== 0) return dayDifference;

  if (firstDayIndex === -1) {
    const namedDayDifference = first.day_of_week.localeCompare(
      second.day_of_week,
    );
    if (namedDayDifference !== 0) return namedDayDifference;
  }

  return first.start_time.localeCompare(second.start_time, undefined, {
    numeric: true,
  });
};

interface SelectClassCascadingProps {
  /** Selected class_id. */
  value: string;
  onChange: (classId: string) => void;
  disabled?: boolean;
  showErrors?: boolean;
  classError?: string;
}

/**
 * Cascading class picker: Grade -> Subject -> Location -> Class.
 * Each step filters down to the matching set of existing classes.
 *
 * Shared by the "Add class" section on the create-student form and the
 * "Enrol in a class" dialog, so both follow the same selection workflow.
 */
export function SelectClassCascading({
  value,
  onChange,
  disabled,
  showErrors = false,
  classError,
}: SelectClassCascadingProps) {
  const id = useId();
  const [classes, setClasses] = useState<ClassTimeWithSubjectAndTutor[]>([]);
  const [selectedGrade, setSelectedGrade] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");

  useEffect(() => {
    classService.getClassTimesAsync().then(setClasses);
  }, []);

  // If a class is already selected (e.g. editing an existing enrolment),
  // backfill the grade/subject/location steps so the cascade stays in sync.
  useEffect(() => {
    if (!value || classes.length === 0) return;
    const matchedClass = classes.find(
      (classTime) => classTime.class_id === value,
    );
    if (!matchedClass) return;
    setSelectedGrade(toSelectValue(matchedClass.grade));
    setSelectedSubject(matchedClass.subject_name || "");
    setSelectedLocation(matchedClass.location || "");
  }, [value, classes]);

  const grades = Array.from(
    new Set(
      classes
        .map((classTime) => toSelectValue(classTime.grade))
        .filter(isNonEmptyString),
    ),
  ).sort(compareGrades);

  const subjects = Array.from(
    new Set(
      classes
        .filter((classTime) => toSelectValue(classTime.grade) === selectedGrade)
        .map((classTime) => classTime.subject_name)
        .filter(isNonEmptyString),
    ),
  ).sort((first, second) => first.localeCompare(second));
  
  const locations = Array.from(
    new Set(
      classes
        .filter(
          (classTime) =>
            toSelectValue(classTime.grade) === selectedGrade &&
            classTime.subject_name === selectedSubject,
        )
        .map((classTime) => classTime.location)
        .filter(isNonEmptyString),
    ),
  ).sort((first, second) => first.localeCompare(second));

  const matchingClasses = classes
    .filter(
      (classTime) =>
        toSelectValue(classTime.grade) === selectedGrade &&
        classTime.subject_name === selectedSubject &&
        classTime.location === selectedLocation,
    )
    .sort(compareClassesChronologically);

  const gradeError =
    showErrors && !value && !selectedGrade ? "Grade is required" : undefined;
  const subjectError =
    showErrors && !value && !selectedSubject ? "Subject is required" : undefined;
  const locationError =
    showErrors && !value && !selectedLocation ? "Location is required" : undefined;
  const classErrorMessage =
    classError || (showErrors && !value ? "Class is required" : undefined);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-grade`}>Grade</FieldLabel>
        <TabSelect
          id={`${id}-grade`}
          label="Grade"
          placeholder="Select grade"
          options={grades.map((grade) => ({ value: grade, label: `Grade ${grade}` }))}
          value={selectedGrade}
          onValueChange={(grade) => {
            if (grade === selectedGrade) return;
            setSelectedGrade(grade);
            setSelectedSubject("");
            setSelectedLocation("");
            onChange("");
          }}
          disabled={disabled}
          invalid={Boolean(gradeError)}
          errorId={gradeError ? `${id}-grade-error` : undefined}
        />
        {gradeError && (
          <FieldError id={`${id}-grade-error`}>{gradeError}</FieldError>
        )}
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-subject`}>Subject</FieldLabel>
        <TabSelect
          id={`${id}-subject`}
          label="Subject"
          placeholder="Select subject"
          options={subjects.map((subject) => ({ value: subject, label: subject }))}
          value={selectedSubject}
          onValueChange={(subject) => {
            if (subject === selectedSubject) return;
            setSelectedSubject(subject);
            setSelectedLocation("");
            onChange("");
          }}
          disabled={disabled || !selectedGrade}
          invalid={Boolean(subjectError)}
          errorId={subjectError ? `${id}-subject-error` : undefined}
        />
        {subjectError && (
          <FieldError id={`${id}-subject-error`}>{subjectError}</FieldError>
        )}
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-location`}>Location</FieldLabel>
        <TabSelect
          id={`${id}-location`}
          label="Location"
          placeholder="Select location"
          options={locations.map((location) => ({
            value: location,
            label: formatValuesRemoveUnderscores(location),
          }))}
          value={selectedLocation}
          onValueChange={(location) => {
            if (location === selectedLocation) return;
            setSelectedLocation(location);
            onChange("");
          }}
          disabled={disabled || !selectedSubject}
          invalid={Boolean(locationError)}
          errorId={locationError ? `${id}-location-error` : undefined}
        />
        {locationError && (
          <FieldError id={`${id}-location-error`}>{locationError}</FieldError>
        )}
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-class`}>Class</FieldLabel>
        <TabSelect
          id={`${id}-class`}
          label="Class"
          placeholder="Select class"
          options={matchingClasses.map((classTime) => ({
            value: classTime.class_id,
            label: `${classTime.day_of_week} ${classTime.start_time} - ${classTime.end_time}${classTime.tutor ? ` (${classTime.tutor})` : ""}`,
          }))}
          value={value}
          onValueChange={onChange}
          disabled={disabled || !selectedLocation}
          invalid={Boolean(classErrorMessage)}
          errorId={classErrorMessage ? `${id}-class-error` : undefined}
        />
        {classErrorMessage && (
          <FieldError id={`${id}-class-error`}>{classErrorMessage}</FieldError>
        )}
      </div>
    </div>
  );
}
