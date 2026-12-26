import React from "react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Combobox, ComboboxChips, ComboboxChip, ComboboxChipsInput, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList, ComboboxTrigger, useComboboxAnchor } from "@/components/ui/combobox";
import { ChevronDown, X } from "lucide-react";
import { ColumnFiltersState } from "@tanstack/react-table";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import { cn } from "@/lib/utils";

const MAX_VISIBLE_BADGES = 2;

const FilterContent = ({
  filterValue,
  filterName,
  placeholderName,
  options,
  columnFilters,
  setColumnFilters,
  disabled = false,
  required = false,
  searchable = false,
}: {
  filterValue: string;
  filterName: string;
  placeholderName: string;
  options: string[];
  columnFilters: ColumnFiltersState;
  setColumnFilters: React.Dispatch<React.SetStateAction<ColumnFiltersState>>;
  disabled?: boolean;
  required?: boolean;
  searchable?: boolean;
}) => {
  const [search, setSearch] = React.useState("");
  const anchor = useComboboxAnchor();
  const getSelected = (id: string): string[] =>
    (columnFilters.find((f) => f.id === id)?.value as string[]) ?? [];

  const toggleValue = (id: string, value: string) => {
    setColumnFilters((prev) => {
      const current = (prev.find((f) => f.id === id)?.value as string[]) ?? [];
      const others = prev.filter((f) => f.id !== id);
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return next.length === 0 ? others : [...others, { id, value: next }];
    });
  };

  const clear = (id: string) => {
    setColumnFilters((prev) => prev.filter((f) => f.id !== id));
  };

  const selected = getSelected(filterValue);
  const visible = selected.slice(0, MAX_VISIBLE_BADGES);
  const overflow = selected.length - visible.length;
  const label = <>{filterName}{required && <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>}</>;

  if (searchable) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-1">
        <Combobox
          multiple
          items={options}
          value={selected}
          inputValue={search}
          disabled={disabled}
          onInputValueChange={setSearch}
          filter={(option: string, query: string) => {
            const name = formatValuesRemoveUnderscores(option).toLowerCase();
            return query.trim().toLowerCase().split(/\s+/).every((word) => name.includes(word));
          }}
          onValueChange={(values: string[]) => {
            setColumnFilters((previous) => {
              const others = previous.filter((item) => item.id !== filterValue);
              return values.length ? [...others, { id: filterValue, value: values }] : others;
            });
            setSearch("");
          }}
        >
          <ComboboxChips ref={anchor} className="w-full flex-nowrap">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {selected.map((value) => (
              <ComboboxChip
                key={value}
                removeLabel={`Remove ${value}`}
                className="h-auto min-h-6 max-w-full flex-row-reverse gap-0 whitespace-normal pl-0 [&_[data-slot=combobox-chip-remove]]:ml-0 [&_[data-slot=combobox-chip-remove]]:mr-1 [&_[data-slot=combobox-chip-remove]]:shrink-0 [&_[data-slot=combobox-chip-remove]]:rounded-l-sm [&_[data-slot=combobox-chip-remove]]:rounded-r-none [&_[data-slot=combobox-chip-remove]]:border-r [&_[data-slot=combobox-chip-remove]]:border-border [&_[data-slot=combobox-chip-remove]]:opacity-100"
              >
                <span className="min-w-0 break-words">{formatValuesRemoveUnderscores(value)}</span>
              </ComboboxChip>
            ))}
            <ComboboxChipsInput className="w-0 min-w-[1ch] flex-[1_1_0%] bg-transparent text-foreground placeholder:text-muted-foreground" placeholder={selected.length ? "" : placeholderName} aria-label={placeholderName} aria-required={required || undefined} disabled={disabled} />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {selected.length > 0 && (
                <button type="button" disabled={disabled} aria-label={`Clear ${filterName} selections`} onClick={() => { clear(filterValue); setSearch(""); }} className="text-muted-foreground hover:text-foreground">
                  <X className="size-4" />
                </button>
              )}
              <ComboboxTrigger disabled={disabled} aria-label={`Show ${filterName}`} className="text-muted-foreground" />
            </div>
          </ComboboxChips>
          <ComboboxContent anchor={anchor} className="min-w-0 w-[var(--anchor-width)]">
            <ComboboxList className="max-h-56 overscroll-y-contain">
              {(option: string) => (
                <ComboboxItem key={option} value={option}>{formatValuesRemoveUnderscores(option)}</ComboboxItem>
              )}
            </ComboboxList>
            <ComboboxEmpty>No matches found.</ComboboxEmpty>
          </ComboboxContent>
        </Combobox>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "h-auto gap-1.5 border-dashed py-1.5",
            ["Terms", "Status"].includes(filterName) && "justify-start text-left [&>svg]:ml-auto hover:bg-muted hover:text-foreground hover:[&>span]:text-foreground dark:hover:bg-muted dark:hover:text-white dark:hover:[&>span]:text-white",
          )}
          disabled={disabled}
        >
          {selected.length === 0 ? (
            label
          ) : (
            <>
              <span className="text-muted-foreground">{label}:</span>
              <div className="flex flex-wrap items-center gap-1">
                {visible.map((value) => (
                  <Badge
                    key={value}
                    variant="secondary"
                    className="rounded-sm px-1 font-normal"
                  >
                    {formatValuesRemoveUnderscores(value)}
                  </Badge>
                ))}
                {overflow > 0 && (
                  <Badge
                    variant="secondary"
                    className="rounded-sm px-1 font-normal"
                  >
                    +{overflow}
                  </Badge>
                )}
              </div>
            </>
          )}
          <ChevronDown className="size-3.5 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[200px]">
        <DropdownMenuLabel className="flex items-center justify-between">
          {label}
          {selected.length > 0 && (
            <button
              className="text-xs font-normal text-muted-foreground hover:underline"
              onClick={() => clear(filterValue)}
            >
              Clear
            </button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option}
            checked={selected.includes(option)}
            onCheckedChange={() => toggleValue(filterValue, option)}
            onSelect={(e) => e.preventDefault()}
          >
            {formatValuesRemoveUnderscores(option)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default FilterContent;
