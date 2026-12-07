"use client";

import React, { useEffect, useState } from "react";
import { campusService, subjectService } from "@/lib/services";
import { Location, SubjectOffering } from "@/lib/api/types";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import * as zod from "zod";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { SelectLocation } from "@/components/_reusable-form-components/select-location";

interface SubjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject?: SubjectOffering | null;
  onSave: (data: {
    subjectName: string;
    grade: string;
    pricePerTerm: string;
    location: string;
  }) => void;
}

const subjectFormSchema = zod.object({
  subjectName: zod.string().trim().min(1, "Subject is required"),
  grade: zod
    .string()
    .regex(/^(?:[1-9]|1[0-2])$/, "Grade must be a whole number from 1 to 12"),
  pricePerTerm: zod.string().refine(
    (value) => {
      if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return false;
      const price = Number(value);
      return Number.isFinite(price) && price >= 0 && price <= 99_999_999.99;
    },
    { message: "Enter a price from 0 to 99,999,999.99 with up to 2 decimal places" },
  ),
  location: zod.string().nonempty("Location is required"),
});

const SubjectDialog = ({
  open,
  onOpenChange,
  subject,
  onSave,
}: SubjectDialogProps) => {
  const form = useForm<zod.infer<typeof subjectFormSchema>>({
    resolver: zodResolver(subjectFormSchema),
    defaultValues: {
      subjectName: "",
      grade: "",
      pricePerTerm: "",
      location: "",
    },
  });

  const [locationOptions, setLocationOptions] = useState<string[]>([]);

  useEffect(() => {
    async function fetchSelectableFieldsData() {
      const fetchedLocations = await campusService.getLocationsAsync();
      setLocationOptions(fetchedLocations);
    }
    fetchSelectableFieldsData();

    if (subject && open) {
      form.reset({
        subjectName: subject.subject_name,
        grade: String(subject.grade),
        pricePerTerm: String(subject.price_per_term),
        location: subject.location,
      });
    } else if (open) {
      form.reset({
        subjectName: "",
        grade: "",
        pricePerTerm: "",
        location: "",
      });
    }
  }, [subject, open, form]);

  const onSubmit = async (data: zod.infer<typeof subjectFormSchema>) => {
    if (subject) {
      await subjectService.updateSubjectAsync(subject.subject_id, {
        subject_name: data.subjectName,
        grade: Number(data.grade),
        location: data.location as Location,
        price_per_term: Number(data.pricePerTerm),
      });
    } else {
      await subjectService.createSubjectAsync({
        subject_name: data.subjectName,
        grade: Number(data.grade),
        location: data.location as Location,
        price_per_term: Number(data.pricePerTerm),
      });
    }
    onSave(data);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {subject ? "Edit Subject" : "Add New Subject"}
          </DialogTitle>
        </DialogHeader>

        <form
          id="subject-data-form"
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
        >
          {/* Subject Name */}
          <Controller
            name="subjectName"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="subject-name">
                  Subject Name
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="subject-name"
                  placeholder="e.g. Mathematics Extension 1, Biology, Selective"
                  {...field}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          {/* Grade */}
          <Controller
            name="grade"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="subject-grade">
                  Grade
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="subject-grade"
                  type="number"
                  min={1}
                  max={12}
                  step={1}
                  {...field}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          {/* Location */}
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
                  options={locationOptions}
                  value={field.value}
                  onChange={field.onChange}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          {/* Price per Term */}
          <Controller
            name="pricePerTerm"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field>
                <FieldLabel htmlFor="subject-price-per-term">
                  Price per Term ($)
                  <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="subject-price-per-term"
                  type="number"
                  min={0}
                  max={99_999_999.99}
                  step="0.01"
                  {...field}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="subject-data-form">
              {subject ? "Save Changes" : "Add Subject"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default SubjectDialog;
