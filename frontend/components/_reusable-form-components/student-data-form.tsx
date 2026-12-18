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
import {
  formatPhoneNumber,
  formatPhoneNumberInput,
} from "@/utils/phone-utils";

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
        !value || (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 12),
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
    .refine((value) => value.replace(/\D/g, "").length <= 10, "Mobile number cannot exceed 10 digits"),
  parent1FullName: zod
    .string()
    .trim()
    .min(1, "Full name of one parent is required"),
  parent1Mobile: zod
    .string()
    .nonempty("Mobile number of one parent is required")
    .refine((value) => value.replace(/\D/g, "").length <= 10, "Mobile number cannot exceed 10 digits"),
  parent2FullName: zod.string().optional(),
  parent2Mobile: zod
    .string()
    .optional()
    .refine((value) => !value || value.replace(/\D/g, "").length <= 10, "Mobile number cannot exceed 10 digits"),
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
  const [collapsedPendingTermIds, setCollapsedPendingTermIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [editingPendingEnrolment, setEditingPendingEnrolment] =
    useState<PendingEnrolment | null>(null);

  const form = useForm<zod.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { ...studentFormDefaults, ...initialValues },
  });

  const [locationOptions, setLocationOptions] = useState<string[]>([]);
  const [statusOptions, setStatusOptions] = useState<string[]>([]);
  const [genderOptions, setGenderOptions] = useState<string[]>([]);

  useEffect(() => {
    async function fetchAndPopulate() {
      const [fetchedLocations, fetchedStatuses, fetchedGenders] =
        await Promise.all([
          campusService.getLocationsAsync(),
          studentService.getStatusesAsync(),
          personService.getGendersAsync(),
        ]);
      setLocationOptions(fetchedLocations);
      setStatusOptions(fetchedStatuses);
      setGenderOptions(fetchedGenders);

      if (studentData) {
        const {
          student_id,
          first_name,
          last_name,
          gender,
          email,
          grade_at_school,
          school,
          location,
          status,
          notes,
          student_mobile,
          suburb_of_home,
          parent1Id,
          parent1FullName,
          parent1Mobile,
          parent1Email,
          parent2Id,
          parent2FullName,
          parent2Mobile,
          parent2Email,
        } = studentData;

        setStudentId(student_id || "");
        setParent1Id(parent1Id || "");
        setParent2Id(parent2Id || "");
        form.setValue("firstName", first_name || "");
        form.setValue("lastName", last_name || "");
        form.setValue("gender", gender || "");
        form.setValue("email", email || "");
        form.setValue("grade", grade_at_school?.toString() ?? "");
        form.setValue("school", school || "");
        form.setValue("location", location || "");
        form.setValue("status", status || "");
        form.setValue("notes", notes || "");
        form.setValue("mobile", student_mobile || "");
        form.setValue("suburb", suburb_of_home || "");
        form.setValue("parent1FullName", parent1FullName || "");
        form.setValue("parent1Mobile", parent1Mobile || "");
        form.setValue("parent1Email", parent1Email || "");
        form.setValue("parent2FullName", parent2FullName || "");
        form.setValue("parent2Mobile", parent2Mobile || "");
        form.setValue("parent2Email", parent2Email || "");
      } else if (initialValues) {
        form.reset({ ...studentFormDefaults, ...initialValues });
      }
    }
    fetchAndPopulate();
  }, [studentData, initialValues, form]);

  useEffect(() => {
    if (studentData) return;

    const fetchClassOptions = async () => {
      const availableTerms = await termService.getTermsAsync();
      setTerms(availableTerms);

      const today = new Date();
      const currentOrNextTerm =
        availableTerms.find(
          (availableTerm) =>
            new Date(availableTerm.start_date) <= today &&
            new Date(availableTerm.end_date) >= today,
        ) ??
        availableTerms.find(
          (availableTerm) => new Date(availableTerm.start_date) >= today,
        );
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
      onSubmit={(event) => {
        if (event.target !== event.currentTarget) return;
        void form.handleSubmit(onSubmit)(event);
      }}
      className="w-full"
    >
      <div className="mt-8 space-y-8">
        <section className="grid grid-cols-4 gap-5">
          <div className="col-span-4 flex justify-between">
            <span className="text-xl font-bold">Student Details</span>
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input id="student-name" {...field} disabled={isViewingMode} />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="student-last-name"
                  {...field}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="student-email"
                  type="email"
                  {...field}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="student-mobile"
                  {...field}
                  type="tel"
                  inputMode="numeric"
                  maxLength={12}
                  value={formatMobileNumber(field.value)}
                  onChange={(event) =>
                    field.onChange(formatMobileNumberInput(event.target.value))
                  }
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <SelectLocation
                  key={field.value}
                  options={locationOptions}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="student-grade"
                  type="number"
                  {...field}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="student-school"
                  type="text"
                  {...field}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="student-suburb"
                  {...field}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <SelectStatus
                  key={field.value}
                  options={statusOptions}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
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
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <SelectGender
                  key={field.value}
                  options={genderOptions}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isViewingMode}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <div className="col-span-2">
            <Controller
              name="notes"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="student-notes">Notes</FieldLabel>
                  <Textarea
                    id="student-notes"
                    placeholder="Additional notes"
                    {...field}
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </div>
        </section>

        <section className="space-y-5">
          <div className="text-xl font-bold">Parents&apos; Details</div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Controller
              name="parent1FullName"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="parent1-full-name">
                    Parent 1 Full Name
                    <span className="text-red-500">*</span>
                  </FieldLabel>
                  <Input
                    id="parent1-full-name"
                    {...field}
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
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
                    <span className="text-red-500">*</span>
                  </FieldLabel>
                  <Input
                    id="parent1-mobile"
                    {...field}
                    type="tel"
                    inputMode="numeric"
                    maxLength={12}
                    value={formatMobileNumber(field.value)}
                    onChange={(event) =>
                      field.onChange(formatMobileNumberInput(event.target.value))
                    }
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <ParentEmailField
              label="Parent 1 Email"
              input={{
                ...form.register("parent1Email"),
                disabled: isViewingMode,
              }}
              error={form.formState.errors.parent1Email?.message}
            />
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Controller
              name="parent2FullName"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <FieldLabel htmlFor="parent2-full-name">
                    Parent 2 Full Name
                  </FieldLabel>
                  <Input
                    id="parent2-full-name"
                    {...field}
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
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
                    id="parent2-mobile"
                    {...field}
                    type="tel"
                    inputMode="numeric"
                    maxLength={12}
                    value={formatMobileNumber(field.value)}
                    onChange={(event) =>
                      field.onChange(formatMobileNumberInput(event.target.value))
                    }
                    disabled={isViewingMode}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <ParentEmailField
              label="Parent 2 Email"
              input={{
                ...form.register("parent2Email"),
                disabled: isViewingMode,
              }}
              error={form.formState.errors.parent2Email?.message}
            />
          </div>
        </section>

        {!studentData && (
          <section className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold">Enrolments</span>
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
