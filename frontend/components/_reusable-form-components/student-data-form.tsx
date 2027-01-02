"use client";

import {
  Location,
  StudentStatus,
  Gender,
  StudentWithParents,
  ClassTimeWithSubjectAndTutor,
  Term,
} from "@/lib/api/types";
import {
  studentService,
  personService,
  campusService,
  classService,
  enrolmentService,
  termService,
} from "@/lib/services";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import * as zod from "zod";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StudentLocationInput } from "./student-location-input";
import { Textarea } from "@/components/ui/textarea";
import { SelectLocation } from "@/components/_reusable-form-components/select-location";
import { SelectStatus } from "@/components/_reusable-form-components/select-status";
import EnrolInClass from "@/components/_reusable-form-components/enrol-in-class";
import { ParentEmailField, parentEmailSchema } from "./parent-email-fields";
import {
  EnrolmentSubjectsTable,
  EnrolmentSubjectRow,
} from "@/components/_reusable/enrolment-subjects-table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SelectGender } from "./select-gender";
import { ChevronDownIcon } from "lucide-react";
import { toast } from "sonner";
import { useAsync } from "@/hooks/use-async";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { CreateParentDataParams } from "@/lib/api/types/person/parent";
import { CreateStudentDataParams } from "@/lib/api/types/person/student";
import { formatPhoneNumber, formatPhoneNumberInput } from "@/utils/phone-utils";
import { getCurrentOrNextTerm } from "@/utils/term-selection";
import styles from "./student-data-form.module.css";

const fieldAccessibility = (
  id: string,
  invalid: boolean,
  required = false,
) => ({
  id,
  "aria-invalid": invalid,
  "aria-describedby": invalid ? `${id}-error` : undefined,
  "aria-required": required || undefined,
});

const formSchema = zod.object({
  firstName: zod.string().trim().min(1, "First name is required"),
  lastName: zod.string().trim().min(1, "Last name is required"),
  gender: zod.string().nonempty("Gender is required"),
  email: zod
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Invalid email address"),
  grade: zod
    .string()
    .min(1, "Grade at school is required")
    .refine(
      (value) =>
        !value ||
        (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 12),
      "Grade at school must be between 1 and 12",
    ),
  school: zod.string().trim().min(1, "School is required"),
  suburb: zod.string().trim().min(1, "Suburb is required"),
  location: zod.string().nonempty("Location is required"),
  status: zod.string().nonempty("Status is required"),
  notes: zod.string().optional(),
  mobile: zod
    .string()
    .min(1, "Mobile number is required")
    .refine(
      (value) => value.replace(/\D/g, "").length <= 10,
      "Mobile number cannot exceed 10 digits",
    ),
  parent1FullName: zod
    .string()
    .trim()
    .min(1, "Full name of one parent is required"),
  parent1Mobile: zod
    .string()
    .nonempty("Mobile number of one parent is required")
    .refine(
      (value) => value.replace(/\D/g, "").length <= 10,
      "Mobile number cannot exceed 10 digits",
    ),
  parent2FullName: zod.string().optional(),
  parent2Mobile: zod
    .string()
    .optional()
    .refine(
      (value) => !value || value.replace(/\D/g, "").length <= 10,
      "Mobile number cannot exceed 10 digits",
    ),
  ...parentEmailSchema.shape,
});

export type StudentFormInitialValues = Partial<zod.infer<typeof formSchema>>;

const studentFormDefaults: zod.infer<typeof formSchema> = {
  firstName: "",
  lastName: "",
  gender: "",
  email: "",
  grade: "",
  school: "",
  location: "",
  status: "active",
  notes: "",
  mobile: "",
  suburb: "",
  parent1FullName: "",
  parent1Mobile: "",
  parent2FullName: "",
  parent2Mobile: "",
  parent1Email: "",
  parent2Email: "",
};

const formatMobileNumber = (value: string | undefined) => {
  return formatPhoneNumber(value);
};

const formatMobileNumberInput = (value: string | undefined) => {
  return formatPhoneNumberInput(value);
};

const normaliseMobileNumber = (value: string) => value.replace(/\D/g, "");

const getStudentFormValues = (
  studentData?: StudentWithParents,
  initialValues?: StudentFormInitialValues,
): zod.infer<typeof formSchema> => {
  if (!studentData) return { ...studentFormDefaults, ...initialValues };

  return {
    ...studentFormDefaults,
    firstName: studentData.first_name ?? "",
    lastName: studentData.last_name ?? "",
    gender: studentData.gender ?? "",
    email: studentData.email ?? "",
    grade: studentData.grade_at_school?.toString() ?? "",
    school: studentData.school ?? "",
    location: studentData.location ?? "",
    status: studentData.status ?? "",
    notes: studentData.notes ?? "",
    mobile: studentData.student_mobile ?? "",
    suburb: studentData.suburb_of_home ?? "",
    parent1FullName: studentData.parent1FullName ?? "",
    parent1Mobile: studentData.parent1Mobile ?? "",
    parent1Email: studentData.parent1Email ?? "",
    parent2FullName: studentData.parent2FullName ?? "",
    parent2Mobile: studentData.parent2Mobile ?? "",
    parent2Email: studentData.parent2Email ?? "",
  };
};

type PendingEnrolment = {
  classTime: ClassTimeWithSubjectAndTutor;
  termId: string;
  classStartDate: string;
};

const StudentDataForm = ({
  studentData,
  isEditing,
  initialValues,
}: {
  studentData?: StudentWithParents;
  isEditing?: boolean;
  initialValues?: StudentFormInitialValues;
}) => {
  const isEditMode = !!studentData && isEditing;
  const isViewingMode = !!studentData && !isEditing;

  const [studentId, setStudentId] = useState<string>("");
  const [parent1Id, setParent1Id] = useState<string>("");
  const [parent2Id, setParent2Id] = useState<string>("");
  const [terms, setTerms] = useState<Term[]>([]);
  const [defaultTermId, setDefaultTermId] = useState("");
  const [isEnrolDialogOpen, setIsEnrolDialogOpen] = useState(false);
  const [pendingEnrolments, setPendingEnrolments] = useState<
    PendingEnrolment[]
  >([]);
  const [collapsedPendingTermIds, setCollapsedPendingTermIds] = useState<
    Set<string>
  >(() => new Set());
  const [editingPendingEnrolment, setEditingPendingEnrolment] =
    useState<PendingEnrolment | null>(null);

  const form = useForm<zod.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: getStudentFormValues(studentData, initialValues),
  });

  const [locationOptions, setLocationOptions] = useState<string[]>([]);
  const [statusOptions, setStatusOptions] = useState<string[]>([]);
  const [genderOptions, setGenderOptions] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function fetchOptions() {
      const [fetchedLocations, fetchedStatuses, fetchedGenders] =
        await Promise.all([
          campusService.getLocationsAsync(),
          studentService.getStatusesAsync(),
          personService.getGendersAsync(),
        ]);
      if (!cancelled) {
        setLocationOptions(fetchedLocations);
        setStatusOptions(fetchedStatuses);
        setGenderOptions(fetchedGenders);
      }
    }
    void fetchOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (studentData) {
      setStudentId(studentData.student_id ?? "");
      setParent1Id(studentData.parent1Id ?? "");
      setParent2Id(studentData.parent2Id ?? "");
      form.reset(getStudentFormValues(studentData));
    } else if (initialValues) {
      form.reset(getStudentFormValues(undefined, initialValues));
    }
  }, [studentData, initialValues, form]);

  useEffect(() => {
    if (studentData) return;

    const fetchClassOptions = async () => {
      const availableTerms = await termService.getTermsAsync();
      setTerms(availableTerms);

      const currentOrNextTerm = getCurrentOrNextTerm(availableTerms);
      setDefaultTermId(currentOrNextTerm?.term_id ?? "");
    };

    fetchClassOptions();
  }, [studentData]);

  const { run, isPending, error } = useAsync();
  const router = useRouter();
  const { isUserTutor } = useAuth();
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  useEffect(() => {
    if (form.formState.isSubmitSuccessful && !isEditMode && !submissionError) {
      form.reset();
    }
  }, [submissionError]);

  async function onSubmit(data: zod.infer<typeof formSchema>) {
    const studentData: CreateStudentDataParams = {
      first_name: data.firstName,
      last_name: data.lastName,
      gender: data.gender as Gender,
      email: data.email,
      grade_at_school: Number(data.grade),
      school: data.school,
      location: data.location as Location,
      status: data.status as StudentStatus,
      notes: data.notes,
      suburb_of_home: data.suburb,
      student_mobile: normaliseMobileNumber(data.mobile),
    };

    const parent1Data: CreateParentDataParams = {
      // full_name: data.parent1FullName,
      parent_id: parent1Id,
      first_name: data.parent1FullName,
      last_name: "",
      parent_mobile: normaliseMobileNumber(data.parent1Mobile),
      email: data.parent1Email || null,
    };

    const parent2Data: CreateParentDataParams = {
      // full_name: data.parent2FullName,
      parent_id: parent2Id,
      first_name: data.parent2FullName || "",
      last_name: "",
      parent_mobile: normaliseMobileNumber(data.parent2Mobile || ""),
      email: data.parent2Email || null,
    };

    run(async () => {
      if (isEditMode) {
        await studentService.updateStudentAsync(studentId, {
          studentData,
          parent1Data,
          parent2Data,
        });
        if (error) {
          setSubmissionError(error.message);
        }
        toast.success("Student updated successfully!", {
          position: "top-center",
        });
        router.replace(`/student/${studentId}`);
        return;
      }

      const createStudentResponse = await studentService.createStudentAsync({
        studentData,
        parent1Data,
        parent2Data,
      });

      if (pendingEnrolments.length > 0 && createStudentResponse) {
        const enrolmentResults = await Promise.allSettled(
          pendingEnrolments.map((pendingEnrolment) =>
            enrolmentService.enrolAsync({
              studentId: createStudentResponse.student_id,
              classId: pendingEnrolment.classTime.class_id,
              termId: pendingEnrolment.termId,
              classStartDate: pendingEnrolment.classStartDate,
            }),
          ),
        );

        if (enrolmentResults.some((result) => result.status === "rejected")) {
          toast.error(
            "Student was created, but one or more classes could not be enrolled.",
          );
        }
      }
      if (error) {
        setSubmissionError(error.message);
      }
      toast.success("Student created successfully!", {
        position: "top-center",
      });
      router.replace(`/student/${createStudentResponse?.student_id}`);
      return;
    });
  }

  // Passed to EnrolDataForm as `onEnrol`: since there's no student yet to
  // enrol against, just stash the validated {classId, termId} selection
  // locally. The actual enrolmentService.enrolAsync calls happen after the
  // student is created, in onSubmit above.
  const addClassToEnrolment = async ({
    classId,
    termId,
    classStartDate,
  }: {
    classId: string;
    termId: string;
    classStartDate: string;
  }) => {
    const isDuplicate = pendingEnrolments.some(
      (pendingEnrolment) =>
        pendingEnrolment.classTime.class_id === classId &&
        pendingEnrolment.termId === termId &&
        pendingEnrolment !== editingPendingEnrolment,
    );
    if (isDuplicate) {
      throw new Error(
        "This class has already been added for the selected term.",
      );
    }

    const classTime = await classService.getClassByIdAsync(classId);
    const updatedEnrolment = { classTime, termId, classStartDate };
    setPendingEnrolments((current) =>
      editingPendingEnrolment
        ? current.map((pendingEnrolment) =>
            pendingEnrolment === editingPendingEnrolment
              ? updatedEnrolment
              : pendingEnrolment,
          )
        : [...current, updatedEnrolment],
    );
  };

  const pendingEnrolmentsByTerm = terms
    .map((term) => ({
      term,
      enrolments: pendingEnrolments.filter(
        (pendingEnrolment) => pendingEnrolment.termId === term.term_id,
      ),
    }))
    .filter(({ enrolments }) => enrolments.length > 0);

  const removePendingEnrolment = (classId: string, termId: string) => {
    setPendingEnrolments((current) =>
      current.filter(
        (pendingEnrolment) =>
          pendingEnrolment.classTime.class_id !== classId ||
          pendingEnrolment.termId !== termId,
      ),
    );
  };

  const resetForm = () => {
    form.reset();
    setPendingEnrolments([]);
    setCollapsedPendingTermIds(new Set());
    setEditingPendingEnrolment(null);
    setIsEnrolDialogOpen(false);
  };

  const openPendingEnrolmentEditor = (
    subjectRow: EnrolmentSubjectRow,
    termId: string,
  ) => {
    const pendingEnrolment = pendingEnrolments.find(
      (item) =>
        item.classTime.class_id === subjectRow.classId &&
        item.termId === termId,
    );
    if (!pendingEnrolment) return;

    setEditingPendingEnrolment(pendingEnrolment);
    setIsEnrolDialogOpen(true);
  };

  const closeEnrolDialog = () => {
    setEditingPendingEnrolment(null);
    setIsEnrolDialogOpen(false);
  };

  return (
    <form
      id="student-data-form"
      aria-label={
        isViewingMode
          ? "Student details"
          : isEditMode
            ? "Edit student"
            : "Create student"
      }
      onSubmit={(event) => {
        if (event.target !== event.currentTarget) return;
        void form.handleSubmit(onSubmit)(event);
      }}
      className={`${styles.form} w-full min-w-0`}
    >
      <div className="mt-8 space-y-8">
        <section
          aria-labelledby="student-details-heading"
          className={`${styles.fields} ${styles.studentFields}`}
        >
          <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="student-details-heading" className="text-xl font-bold">
                Student Details
              </h2>
              {isEditMode && (
                <p className="mt-1 text-sm text-muted-foreground">
                  You are editing student details.
                </p>
              )}
            </div>
            {isViewingMode && (
              <div className="flex items-center gap-2">
                <Badge
                  variant={studentData?.is_on_trial ? "default" : "secondary"}
                >
                  {studentData?.is_on_trial
                    ? "On 5-week trial"
                    : "Not on 5-week trial"}
                </Badge>
                {!isUserTutor() && (
                  <Button
                    type="button"
                    onClick={() => router.push(`/student/update/${studentId}`)}
                  >
                    Edit
                  </Button>
                )}
              </div>
            )}
          </div>

          <Controller
            name="firstName"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-name">
                  First name
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <Input
                  {...field}
                  {...fieldAccessibility(
                    "student-name",
                    fieldState.invalid,
                    true,
                  )}
                  autoComplete="section-student given-name"
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-name-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />
          <Controller
            name="lastName"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-last-name">
                  Last name
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <Input
                  {...field}
                  {...fieldAccessibility(
                    "student-last-name",
                    fieldState.invalid,
                    true,
                  )}
                  autoComplete="section-student family-name"
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-last-name-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-email">
                  Email
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <Input
                  type="email"
                  {...field}
                  {...fieldAccessibility(
                    "student-email",
                    fieldState.invalid,
                    true,
                  )}
                  autoComplete="section-student email"
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-email-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />
          <Controller
            name="mobile"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-mobile">
                  Mobile
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <Input
                  {...field}
                  {...fieldAccessibility(
                    "student-mobile",
                    fieldState.invalid,
                    true,
                  )}
                  type="tel"
                  autoComplete="section-student tel"
                  inputMode="numeric"
                  maxLength={12}
                  value={formatMobileNumber(field.value)}
                  onChange={(event) =>
                    field.onChange(formatMobileNumberInput(event.target.value))
                  }
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-mobile-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />

          <Controller
            name="location"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-location">
                  Location
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <SelectLocation
                  triggerProps={{
                    ...fieldAccessibility(
                      "student-location",
                      fieldState.invalid,
                      true,
                    ),
                    onBlur: field.onBlur,
                    ref: field.ref,
                  }}
                  options={locationOptions}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-location-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />

          <Controller
            name="grade"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-grade">
                  Grade at school
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <Input
                  type="number"
                  {...field}
                  {...fieldAccessibility(
                    "student-grade",
                    fieldState.invalid,
                    true,
                  )}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-grade-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />

          <Controller
            name="school"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-school">
                  School
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <StudentLocationInput
                  locationType="school"
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onBlur={field.onBlur}
                  onValueChange={field.onChange}
                  {...fieldAccessibility(
                    "student-school",
                    fieldState.invalid,
                    true,
                  )}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-school-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />

          <Controller
            name="suburb"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-suburb">
                  Suburb of home
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <StudentLocationInput
                  locationType="suburb"
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onBlur={field.onBlur}
                  onValueChange={field.onChange}
                  {...fieldAccessibility(
                    "student-suburb",
                    fieldState.invalid,
                    true,
                  )}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-suburb-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />

          <Controller
            name="status"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-status">
                  Status
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <SelectStatus
                  triggerProps={{
                    ...fieldAccessibility(
                      "student-status",
                      fieldState.invalid,
                      true,
                    ),
                    onBlur: field.onBlur,
                    ref: field.ref,
                  }}
                  options={statusOptions}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-status-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />
          <Controller
            name="gender"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="student-gender">
                  Gender
                  <span aria-hidden="true" className="text-red-500">
                    *
                  </span>
                </FieldLabel>
                <SelectGender
                  triggerProps={{
                    ...fieldAccessibility(
                      "student-gender",
                      fieldState.invalid,
                      true,
                    ),
                    onBlur: field.onBlur,
                    ref: field.ref,
                  }}
                  options={genderOptions}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError
                    id="student-gender-error"
                    errors={[fieldState.error]}
                  />
                )}
              </Field>
            )}
          />
          <div className="col-span-full">
            <Controller
              name="notes"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="student-notes">Notes</FieldLabel>
                  <Textarea
                    placeholder="Additional notes"
                    {...field}
                    {...fieldAccessibility("student-notes", fieldState.invalid)}
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError
                      id="student-notes-error"
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />
          </div>
        </section>

        <section
          aria-labelledby="parents-details-heading"
          className="space-y-5"
        >
          <h2 id="parents-details-heading" className="text-xl font-bold">
            Parents&apos; Details
          </h2>
          <div className={styles.fields}>
            <Controller
              name="parent1FullName"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="parent1-full-name">
                    Parent 1 Full Name
                    <span aria-hidden="true" className="text-red-500">
                      *
                    </span>
                  </FieldLabel>
                  <Input
                    {...field}
                    {...fieldAccessibility(
                      "parent1-full-name",
                      fieldState.invalid,
                      true,
                    )}
                    autoComplete="section-parent1 name"
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError
                      id="parent1-full-name-error"
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />
            <Controller
              name="parent1Mobile"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="parent1-mobile">
                    Parent 1 Mobile
                    <span aria-hidden="true" className="text-red-500">
                      *
                    </span>
                  </FieldLabel>
                  <Input
                    {...field}
                    {...fieldAccessibility(
                      "parent1-mobile",
                      fieldState.invalid,
                      true,
                    )}
                    type="tel"
                    autoComplete="section-parent1 tel"
                    inputMode="numeric"
                    maxLength={12}
                    value={formatMobileNumber(field.value)}
                    onChange={(event) =>
                      field.onChange(
                        formatMobileNumberInput(event.target.value),
                      )
                    }
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError
                      id="parent1-mobile-error"
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />
            <ParentEmailField
              label="Parent 1 Email"
              input={{
                ...form.register("parent1Email"),
                autoComplete: "section-parent1 email",
                disabled: isViewingMode,
              }}
              error={form.formState.errors.parent1Email?.message}
            />
          </div>
          <div className={styles.fields}>
            <Controller
              name="parent2FullName"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="parent2-full-name">
                    Parent 2 Full Name
                  </FieldLabel>
                  <Input
                    {...field}
                    {...fieldAccessibility(
                      "parent2-full-name",
                      fieldState.invalid,
                    )}
                    autoComplete="section-parent2 name"
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError
                      id="parent2-full-name-error"
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />
            <Controller
              name="parent2Mobile"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="parent2-mobile">
                    Parent 2 Mobile
                  </FieldLabel>
                  <Input
                    {...field}
                    {...fieldAccessibility(
                      "parent2-mobile",
                      fieldState.invalid,
                    )}
                    type="tel"
                    autoComplete="section-parent2 tel"
                    inputMode="numeric"
                    maxLength={12}
                    value={formatMobileNumber(field.value)}
                    onChange={(event) =>
                      field.onChange(
                        formatMobileNumberInput(event.target.value),
                      )
                    }
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError
                      id="parent2-mobile-error"
                      errors={[fieldState.error]}
                    />
                  )}
                </Field>
              )}
            />
            <ParentEmailField
              label="Parent 2 Email"
              input={{
                ...form.register("parent2Email"),
                autoComplete: "section-parent2 email",
                disabled: isViewingMode,
              }}
              error={form.formState.errors.parent2Email?.message}
            />
          </div>
        </section>

        {!studentData && (
          <section
            aria-labelledby="student-enrolments-heading"
            className="space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="student-enrolments-heading" className="text-xl font-bold">
                Enrolments
              </h2>
              <EnrolInClass
                isOpen={isEnrolDialogOpen}
                onOpen={() => setIsEnrolDialogOpen(true)}
                onClose={closeEnrolDialog}
                defaultValues={
                  editingPendingEnrolment
                    ? {
                        classId: editingPendingEnrolment.classTime.class_id,
                        termId: editingPendingEnrolment.termId,
                        classStartDate: editingPendingEnrolment.classStartDate,
                      }
                    : { termId: defaultTermId }
                }
                confirmText={
                  editingPendingEnrolment ? "Save changes" : "Add class"
                }
                onEnrol={addClassToEnrolment}
                afterSubmit={({ termId }) => {
                  setCollapsedPendingTermIds((current) => {
                    if (!current.has(termId)) return current;
                    const updated = new Set(current);
                    updated.delete(termId);
                    return updated;
                  });
                  closeEnrolDialog();
                }}
              />
            </div>

            {pendingEnrolmentsByTerm.map(({ term, enrolments }) => (
              <div key={term.term_id} className="mt-4">
                <Collapsible
                  className="rounded-md data-[state=open]:bg-muted"
                  open={!collapsedPendingTermIds.has(term.term_id)}
                  onOpenChange={(open) => {
                    setCollapsedPendingTermIds((current) => {
                      const updated = new Set(current);
                      if (open) updated.delete(term.term_id);
                      else updated.add(term.term_id);
                      return updated;
                    });
                  }}
                >
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="group w-full bg-muted text-md"
                    >
                      {term.year} Term {term.name}
                      <ChevronDownIcon className="ml-auto group-data-[state=open]:rotate-180" />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="p-1">
                    <EnrolmentSubjectsTable
                      term={term}
                      enrolments={enrolments.map((pendingEnrolment) => ({
                        id: `${pendingEnrolment.classTime.class_id}-${pendingEnrolment.termId}`,
                        classId: pendingEnrolment.classTime.class_id,
                        subjectName:
                          pendingEnrolment.classTime.subject_name ?? "—",
                        grade: pendingEnrolment.classTime.grade,
                        dayOfWeek: pendingEnrolment.classTime.day_of_week,
                        startTime: pendingEnrolment.classTime.start_time,
                        location: pendingEnrolment.classTime.location,
                        tutor: pendingEnrolment.classTime.tutor,
                      }))}
                      onEdit={(subjectRow) =>
                        openPendingEnrolmentEditor(subjectRow, term.term_id)
                      }
                      onDelete={(subjectRow) =>
                        removePendingEnrolment(subjectRow.classId, term.term_id)
                      }
                    />
                  </CollapsibleContent>
                </Collapsible>
              </div>
            ))}
          </section>
        )}
      </div>

      <br />

      <div className="py-5" hidden={isViewingMode}>
        <Field orientation="horizontal">
          <Button type="submit" form="student-data-form" disabled={isPending}>
            {isPending
              ? "In progress..."
              : isEditMode
                ? "Update Student"
                : "Create Student"}
          </Button>
          {isEditMode ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => router.replace(`/student/${studentId}`)}
              disabled={isPending}
            >
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              onClick={resetForm}
              disabled={isPending}
            >
              Reset
            </Button>
          )}
        </Field>
      </div>
    </form>
  );
};

export default StudentDataForm;
