"use client";

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { studentService } from "@/lib/services";

type SchoolInputProps = Omit<React.ComponentProps<typeof Input>, "onChange"> & {
  onValueChange: (value: string) => void;
};

export function SchoolInput({ value, onValueChange, onBlur, onFocus, onKeyDown, disabled, ...props }: SchoolInputProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [result, setResult] = useState<{ query: string; schools: string[]; error?: boolean }>();
  const query = String(value ?? "").trim();
  const showSuggestions = open && !disabled && query.length >= 3;
  const currentResult = result?.query === query ? result : undefined;
  const schools = currentResult?.schools ?? [];

  useEffect(() => {
    if (!showSuggestions) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const matches = await studentService.searchSchoolsAsync(query);
        if (!cancelled) setResult({ query, schools: matches });
      } catch {
        if (!cancelled) setResult({ query, schools: [], error: true });
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, showSuggestions]);

  const selectSchool = (school: string) => {
    onValueChange(school);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div className="relative">
      <Input
        {...props}
        value={value}
        disabled={disabled}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showSuggestions}
        aria-controls={showSuggestions ? listId : undefined}
        aria-activedescendant={showSuggestions && activeIndex >= 0 && activeIndex < schools.length ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={(event) => { setOpen(true); onFocus?.(event); }}
        onBlur={(event) => { setOpen(false); setActiveIndex(-1); onBlur?.(event); }}
        onKeyDown={(event) => {
          if (showSuggestions && schools.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setActiveIndex((index) => event.key === "ArrowDown"
              ? (index + 1) % schools.length
              : (index <= 0 ? schools.length - 1 : index - 1));
          } else if (showSuggestions && event.key === "Enter" && schools[activeIndex]) {
            event.preventDefault();
            selectSchool(schools[activeIndex]);
          } else if (event.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
          }
          onKeyDown?.(event);
        }}
      />
      {showSuggestions && (
        <div className="absolute z-20 mt-1 w-full rounded-md border bg-popover text-popover-foreground shadow-md">
          <ul id={listId} role="listbox" aria-label="School suggestions" className="max-h-60 overflow-y-auto p-1">
            {schools.map((school, index) => (
              <li
                key={school}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={activeIndex === index}
                className={`cursor-pointer rounded-sm px-3 py-2 text-sm ${activeIndex === index ? "bg-accent" : "hover:bg-accent"}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectSchool(school)}
              >
                {school}
              </li>
            ))}
          </ul>
          {!schools.length && (
            <p role="status" className="px-3 pb-2 text-sm text-muted-foreground">
              {!currentResult ? "Searching…" : currentResult.error ? "Unable to search schools." : "No results found."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
