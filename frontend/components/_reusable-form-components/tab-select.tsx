"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TabSelectProps {
  id?: string;
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: ReactNode }[];
  onValueChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  errorId?: string;
}

// Select menus are portalled and trap focus while open. Find the next field
// relative to the trigger once the menu has closed and the cascade has updated.
function focusAdjacentField(trigger: HTMLButtonElement, direction: 1 | -1) {
  const scope =
    trigger.closest('[role="dialog"]') ?? trigger.closest("form") ?? document;
  const fields = Array.from(
    scope.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]',
    ),
  ).filter(
    (field) =>
      field.tabIndex >= 0 &&
      !field.matches(":disabled") &&
      !field.closest('[inert], [aria-hidden="true"]') &&
      field.getClientRects().length > 0 &&
      getComputedStyle(field).visibility !== "hidden",
  );
  const index = fields.indexOf(trigger);
  const next = index < 0 ? undefined : fields[index + direction];
  if (!next && index >= 0 && scope instanceof HTMLElement && scope.role === "dialog") {
    fields[direction === 1 ? 0 : fields.length - 1]?.focus();
    return;
  }
  (next ?? trigger).focus();
}

export function TabSelect({
  id,
  label,
  value,
  placeholder,
  options,
  onValueChange,
  disabled,
  invalid,
  errorId,
}: TabSelectProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tabDirection = useRef<1 | -1 | null>(null);

  return (
    <Select
      value={value}
      onValueChange={(nextValue) => {
        if (nextValue) onValueChange(nextValue);
      }}
      disabled={disabled}
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) tabDirection.current = null;
        setOpen(nextOpen);
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={errorId}
        ref={triggerRef}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        onKeyDown={(event) => {
          if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey)
            return;

          event.preventDefault();
          tabDirection.current = event.shiftKey ? -1 : 1;
          if (!event.shiftKey && event.target instanceof HTMLElement) {
            const option = event.target.closest<HTMLElement>("[data-select-value]");
            const selectedValue = option?.dataset.selectValue;
            if (selectedValue !== undefined && selectedValue !== value) {
              onValueChange(selectedValue);
            }
          }
          setOpen(false);
        }}
        onCloseAutoFocus={(event) => {
          const direction = tabDirection.current;
          if (direction && triggerRef.current) {
            event.preventDefault();
            tabDirection.current = null;
            focusAdjacentField(triggerRef.current, direction);
          }
        }}
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            data-select-value={option.value}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
