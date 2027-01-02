"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { getPhoneFieldError } from "@/lib/validation/phone";
import { formatPhoneNumber, formatPhoneNumberInput } from "@/utils/phone-utils";

type PhoneNumberInputProps = Omit<React.ComponentProps<typeof Input>, "onChange" | "type"> & {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string;
};

export function PhoneNumberInput({ id, value, onValueChange, onBlur, required = false, error, ...props }: PhoneNumberInputProps) {
  const [touched, setTouched] = useState(false);
  const fieldError = error || (touched ? getPhoneFieldError(value, required) : undefined);

  return (
    <>
      <Input
        {...props}
        id={id}
        type="tel"
        inputMode="numeric"
        maxLength={12}
        required={required}
        value={formatPhoneNumber(value)}
        aria-invalid={Boolean(fieldError)}
        aria-describedby={fieldError ? `${id}-error` : undefined}
        onChange={(event) => onValueChange(formatPhoneNumberInput(event.target.value))}
        onBlur={(event) => { setTouched(true); onBlur?.(event); }}
      />
      {fieldError && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{fieldError}</p>}
    </>
  );
}
