"use client";

import React, { useImperativeHandle, useState } from "react";

import { Controller, useForm } from "react-hook-form";
import { useAsync } from "@/hooks/use-async";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import { SelectClassCascading } from "@/components/_reusable-form-components/select-class-cascading";
import { SelectTerm } from "@/components/_reusable-form-components/select-term";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { enrolmentService, termService } from "@/lib/services";
import { toast } from "sonner";
import { Term } from "@/lib/api/types";
export interface EnrolmentData {
  studentId: string;
  classId: string;
  termId: string;
  classStartDate: string;
}

export interface EnrolDataFormHandle {
  submit: () => void;
}

export type EnrolmentSelection = {
  classId: string;
  termId: string;
  classStartDate: string;
};

interface EnrolDataFormProps {
  studentId?: string;
  // Pre-fill the form, e.g. when editing a previously-added pending enrolment.
  defaultValues?: {
    classId?: string;
    termId?: string;
    classStartDate?: string;
  };
  // If provided, submission calls this instead of enrolling via the API
  // directly. Lets the form be reused before a student exists yet (e.g. the
  // create-student flow, which only wants the selected classId/termId to
  // stash locally and enrol later once the student has been created).
  onEnrol?: (data: EnrolmentSelection) => Promise<void> | void;
  afterSubmit?: (data: EnrolmentSelection) => void;
  ref?: React.Ref<EnrolDataFormHandle>;
}

export default function EnrolDataForm({
  studentId,
  defaultValues,
  onEnrol,
  afterSubmit,
  ref,
}: EnrolDataFormProps) {
  // isEditing?
  // disabled student selection, if passed in from prop

  const { run } = useAsync();
  const [showClassErrors, setShowClassErrors] = useState(false);

  const formSchema = zod.object({
    classId: zod.string().nonempty("Class is required"),
    termId: zod.string().nonempty("Term is required"),
    classStartDate: zod.string().nonempty("Class start date is required"),
  });

  // Do all classes always run every term?
  const form = useForm<zod.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      classId: defaultValues?.classId ?? "",
      termId: defaultValues?.termId ?? "",
      classStartDate:
        defaultValues?.classStartDate ??
        (() => {
          const today = new Date();
          return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        })(),
    },
  });

  async function onSubmit(data: zod.infer<typeof formSchema>) {
    console.log({ formData: data });
    toast.success(
      onEnrol
        ? "Class added. It will be enrolled when the student is created."
        : "Successfully enrolled student in class",
    );
    afterSubmit?.(data);
  }

  useImperativeHandle(ref, () => ({
    submit() {
      setShowClassErrors(true);
      form.handleSubmit((data) => {
        run(async () => {
          if (studentId) {
            const existingEnrolments =
              await enrolmentService.getEnrolmentsByStudentIdAsync(studentId);
            const alreadyEnrolled = existingEnrolments.some(
              (enrolment) =>
                enrolment.class_id === data.classId &&
                enrolment.term_id === data.termId,
            );

            if (alreadyEnrolled) {
              form.setError("classId", {
                type: "validate",
                message:
                  "This class has already been added for the selected term.",
              });
              return;
            }
          }

          if (onEnrol) {
            // Deferred/local mode: let the caller decide what to do with
            // the selection (e.g. add to a pending list) instead of
            // hitting the enrolment API directly.
            try {
              await onEnrol(data);
            } catch (error) {
              if (
                error instanceof Error &&
                error.message ===
                  "This class has already been added for the selected term."
              ) {
                form.setError("classId", {
                  type: "validate",
                  message: error.message,
                });
                return;
              }

              throw error;
            }
          } else {
            await enrolmentService.enrolAsync({
              studentId: studentId!,
              classId: data.classId,
              termId: data.termId,
              classStartDate: data.classStartDate,
            });
          }

          // try-catch
          // if no errors, then call onSubmit
          onSubmit(data);
        });
      })();
    },
  }));

  const onTermChange = async (termData: Partial<Term>) => {
    console.log({ termData });
    let termId = termData.term_id;
    if (!termId) {
      const newlyCreatedTerm = await termService.createTermAsync({
        year: termData.year!,
        name: termData.name!,
        start_date: termData.start_date!,
        end_date: termData.end_date!,
      });
      termId = newlyCreatedTerm.term_id;
    } else {
      await termService.updateTermAsync(termData.term_id!, {
        start_date: termData.start_date!,
        end_date: termData.end_date!,
      });
    }
    form.setValue("termId", termId);
  };

  return (
    <div>
      <form id="enrol-data-form" className="w-full flex flex-col gap-4">
        <div className="w-full">
          <Controller
            name="classId"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <SelectClassCascading
                  value={field.value}
                  onChange={field.onChange}
                  showErrors={showClassErrors}
                  classError={fieldState.error?.message}
                />
              </Field>
            )}
          />
        </div>
        <div className="grid w-full items-start gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <Controller
              name="termId"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field className="flex">
                  <SelectTerm value={field.value} onChange={onTermChange} />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor="class-start-date">Class Start Date</FieldLabel>
            <Controller
              name="classStartDate"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field>
                  <input
                    id="class-start-date"
                    type="date"
                    className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                    {...field}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </div>
        </div>
      </form>
    </div>
  );
}
