import { useEffect, useRef, useState } from "react";

import { termService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";

import { DateRangePicker } from "../ui/date-range-picker";
import { TabSelect } from "./tab-select";
import { Term } from "@/lib/api/types";
import { Badge } from "../ui/badge";
import { dateIsInThePast } from "@/utils/date-utils";
import { DateRange } from "react-day-picker";
import { addDays } from "date-fns/addDays";
import { getCurrentOrNextTerm } from "@/utils/term-selection";

const MIN_YEAR = parseInt(process.env.MIN_YEAR || "2024");
const MAX_YEAR = parseInt(
  process.env.MAX_YEAR || `${new Date().getFullYear() + 1}`,
);
const N_TERMS = parseInt(process.env.N_TERMS || "5");

enum TermStatus {
  FUTURE = "Future",
  CURRENT = "Current",
  PAST = "Past",
}

interface SelectTermProps {
  value?: string;
  onChange?: (termData: Partial<Term>) => void;
  disabled?: boolean;
  inlineDateRange?: boolean;
  preferCurrentOrNext?: boolean;
}

const SelectTerm = (props: SelectTermProps) => {
  const { value, onChange, disabled, inlineDateRange = false, preferCurrentOrNext = false } = props;
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  valueRef.current = value;
  onChangeRef.current = onChange;

  const minYear = MIN_YEAR;
  const maxYear = MAX_YEAR;
  const selectableYears = Array.from(
    { length: maxYear - minYear + 1 },
    (_, i) => minYear + i,
  );
  const selectableTermNumbers = Array.from(
    { length: N_TERMS },
    (_, i) => i + 1,
  );

  const [selectedYear, setSelectedYear] = useState<number | undefined>(
    undefined,
  );
  const [selectedTermNumber, setSelectedTermNumber] = useState<
    number | undefined
  >(undefined);
  const [minDate, setMinDate] = useState<Date | undefined>(undefined);
  const [maxDate, setMaxDate] = useState<Date | undefined>(undefined);

  const [selectedTermStartDate, selectSelectedTermStartDate] = useState<
    Date | undefined
  >(undefined);
  const [selectedTermEndDate, setSelectedTermEndDate] = useState<
    Date | undefined
  >(undefined);

  const [allTerms, setAllTerms] = useState<Term[]>([]);

  const { run } = useAsync();

  // VALIDATE NO OVERLAPPING TERMS?
  const getTermWithLargestDate = () => {
    const sortedTerms = [...allTerms].sort(
      (a, b) => new Date(b.end_date).getTime() - new Date(a.end_date).getTime(),
    );
    return sortedTerms[0];
  };

  const findExistingTerm = (year: number, termNumber: number) => {
    return allTerms.find(
      (term) => term.year === year && term.name === termNumber,
    );
  };

  const termIsCurrent = (term?: Term) => {
    if (!term) return false;
    const now = new Date();
    const start = new Date(term.start_date);
    const end = new Date(term.end_date);
    return start <= now && now <= end;
  };

  const getTermStatus = (): TermStatus | undefined => {
    if (!selectedYear || !selectedTermNumber) return undefined;
    if (dateIsInThePast(new Date(selectedYear!, 11, 31)))
      return TermStatus.PAST;
    const term = findExistingTerm(selectedYear!, selectedTermNumber!);
    if (!term) return TermStatus.FUTURE;
    if (termIsCurrent(term)) return TermStatus.CURRENT;

    const now = new Date();
    const start = new Date(term.start_date);
    const end = new Date(term.end_date);

    if (start <= now && now <= end) return TermStatus.CURRENT;
    if (end < now) return TermStatus.PAST;
    return TermStatus.FUTURE;
  };

  useEffect(() => {
    setSelectedYear(new Date().getFullYear());
    run(async () => {
      const data = await termService.getTermsAsync();
      setAllTerms(data);

      const selectedTerm = valueRef.current
        ? data.find((term) => term.term_id === valueRef.current)
        : preferCurrentOrNext ? getCurrentOrNextTerm(data) : data.find(termIsCurrent);
      setSelectedYear(
        selectedTerm ? selectedTerm.year : new Date().getFullYear(),
      );
      setSelectedTermNumber(selectedTerm?.name);
      selectSelectedTermStartDate(
        selectedTerm ? new Date(selectedTerm.start_date) : new Date(),
      );
      setSelectedTermEndDate(
        selectedTerm
          ? new Date(selectedTerm.end_date)
          : new Date(new Date().getFullYear(), 11, 31),
      );
      if (selectedTerm && !valueRef.current) onChangeRef.current?.(selectedTerm);
    });
  }, [run, preferCurrentOrNext]);

  useEffect(() => {
    const term = allTerms.find((item) => item.term_id === value);
    if (!term) return;
    setSelectedYear(term.year);
    setSelectedTermNumber(term.name);
    selectSelectedTermStartDate(new Date(term.start_date));
    setSelectedTermEndDate(new Date(term.end_date));
  }, [allTerms, value]);

  useEffect(() => {
    if (!selectedYear) return;
    setMinDate(new Date(selectedYear, 0, 1));
    setMaxDate(new Date(selectedYear, 11, 31));
  }, [selectedYear]);

  const selectTerm = (year: number, termNumber: number | undefined) => {
    setSelectedYear(year);
    setSelectedTermNumber(termNumber);
    if (!termNumber) return;

    const foundTerm = findExistingTerm(year, termNumber);
    if (foundTerm) {
      selectSelectedTermStartDate(new Date(foundTerm.start_date));
      setSelectedTermEndDate(new Date(foundTerm.end_date));
      onChange?.(foundTerm);
      return;
    }
    if (year < new Date().getFullYear()) return;

    const lastTerm = getTermWithLargestDate();
    const yearStart = new Date(year, 0, 1);
    const lastTermEnd = lastTerm ? new Date(lastTerm.end_date) : new Date();
    const start = lastTermEnd > yearStart ? addDays(lastTermEnd, 1) : yearStart;
    const end = new Date(year, 11, 31);
    selectSelectedTermStartDate(start);
    setSelectedTermEndDate(end);
    onChange?.({
      year,
      name: termNumber,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
    });
  };

  const disableEditTermDates = () => {
    // only allow selecting current term for now
    return true;
    // Can the currently logged in user edit the term dates? Only if they are creating a new term (i.e. there isn't already a term with the same year and number)
    return getTermStatus() === TermStatus.PAST;
  };

  return (
    <div
      className={
        inlineDateRange
          ? "flex flex-wrap items-center gap-2"
          : "space-y-2"
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="shrink-0">Year:</span>
        <TabSelect
          label="Year"
          placeholder="Select a year"
          value={selectedYear?.toString() ?? ""}
          onValueChange={(yearStr) => selectTerm(parseInt(yearStr), selectedTermNumber)}
          options={selectableYears.map((year) => ({
            value: year.toString(),
            label: year.toString(),
          }))}
          disabled={disabled}
        />
        <span className="shrink-0">Term:</span>
        <TabSelect
          label="Term"
          placeholder="Select a term number"
          value={selectedTermNumber?.toString() ?? ""}
          onValueChange={(term) => selectedYear && selectTerm(selectedYear, parseInt(term))}
          options={selectableTermNumbers.map((termNumber) => ({
            value: termNumber.toString(),
            label: termNumber.toString(),
          }))}
          disabled={disabled}
        />

        {!getTermStatus() ? null : (
          <Badge variant="outline" className="text-xs py-0">
            {getTermStatus()}
          </Badge>
        )}
      </div>
      <DateRangePicker
        className="mx-0 justify-start"
        isDisabled={disableEditTermDates()}
        startDate={selectedTermStartDate}
        endDate={selectedTermEndDate}
        onChange={(dateRange: DateRange | undefined) => {
          if (!dateRange) return;
          selectSelectedTermStartDate(dateRange.from);
          setSelectedTermEndDate(dateRange.to);
          onChange?.({
            term_id: findExistingTerm(selectedYear!, selectedTermNumber!)
              ?.term_id,
            year: selectedYear,
            name: selectedTermNumber,
            start_date: dateRange.from?.toISOString(),
            end_date: dateRange.to?.toISOString(),
          });
        }}
        minDate={minDate}
        maxDate={maxDate}
      />
    </div>
  );
};

export { SelectTerm };
