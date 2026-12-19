"use client";

import { useId, type ComponentProps } from "react";
import * as zod from "zod";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const optionalEmail = zod.string().trim().refine(
  (value) => !value || zod.email().safeParse(value).success,
  "Enter a valid email address",
);

export const parentEmailSchema = zod.object({
  parent1Email: optionalEmail,
  parent2Email: optionalEmail,
});

export function ParentEmailField({
  label,
  input,
  error,
}: {
  label: string;
  input: ComponentProps<typeof Input>;
  error?: string;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        {...input}
        id={id}
        type="email"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}
