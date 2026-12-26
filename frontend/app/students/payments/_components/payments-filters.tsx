"use client";

import { SCHOOL_GRADE_OPTIONS } from "@/utils/school-grades";
import { useMemo } from "react";
import { X } from "lucide-react";
import { PaymentWithDetails, Term } from "@/lib/api/types";
import FilterContent from "@/components/filter-content";
import { FilterRow } from "@/components/filter-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DownloadPaymentsReport from "./download-payments-report";
import { PaymentFilters } from "./use-payment-filters";
import { Constants } from "@/types/database.types";

const DAY_ORDER = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

type PaymentsFiltersProps = {
  payments: PaymentWithDetails[];
  terms: Term[];
  paymentFilters: PaymentFilters;
};

const PaymentsFilters = ({
  payments,
  terms,
  paymentFilters,
}: PaymentsFiltersProps) => {
  const {
    columnFilters,
    setColumnFilters,
    searchValue,
    setSearchValue,
    filteredPayments,
    hasActiveFilters,
    clearFilters,
  } = paymentFilters;

  const termOptions = useMemo(() => {
    const labelsFromTerms = terms
      .map((term) => `Term ${term.name} ${term.year}`)
      .sort((a, b) => {
        const [, aTerm, aYear] = a.split(" ");
        const [, bTerm, bYear] = b.split(" ");
        return Number(aYear) - Number(bYear) || Number(aTerm) - Number(bTerm);
      });

    return labelsFromTerms;
  }, [terms]);

  const dayOptions = useMemo(
    () =>
      DAY_ORDER.filter((day) =>
        payments.some((payment) => payment.day_of_week === day),
      ),
    [payments],
  );

  const gradeOptions = SCHOOL_GRADE_OPTIONS;

  const subjectOptions = useMemo(
    () =>
      [
        ...new Set(
          payments.map((payment) => payment.subject_name).filter(Boolean),
        ),
      ].sort(),
    [payments],
  );

  const paymentTypeOptions = useMemo(
    () => [...new Set(payments.map((payment) => payment.payment_type))].sort(),
    [payments],
  );

  const paymentStatusOptions = [...Constants.public.Enums.PaymentStatus];

  const locationOptions = useMemo(
    () => [...new Set(payments.map((payment) => payment.location))].sort(),
    [payments],
  );

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <FilterRow primary>
        <FilterContent
          searchable
          filterValue="day_of_week"
          filterName="Days"
          placeholderName="Day"
          options={dayOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="grade"
          filterName="Grades"
          placeholderName="Grade"
          options={gradeOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="subject_name"
          filterName="Subjects"
          placeholderName="Subject"
          options={subjectOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent searchable
          filterValue="term_label"
          filterName="Terms"
          placeholderName="Term"
          options={termOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        </FilterRow>
        <FilterRow>
        <FilterContent
          searchable
          filterValue="location"
          filterName="Locations"
          placeholderName="Location"
          options={locationOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="payment_type"
          filterName="Payment Types"
          placeholderName="Payment Type"
          options={paymentTypeOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        <FilterContent
          searchable
          filterValue="status"
          filterName="Payment Statuses"
          placeholderName="Payment Status"
          options={paymentStatusOptions}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
        />
        </FilterRow>
        <div className="flex justify-end">
          <DownloadPaymentsReport payments={filteredPayments} />
        </div>

        <div className="flex justify-end">
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground"
              onClick={clearFilters}
            >
              <X className="size-3.5" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <Input
        className="max-w-md"
        placeholder="Type to filter..."
        value={searchValue}
        onChange={(event) => setSearchValue(event.target.value)}
      />
    </div>
  );
};

export default PaymentsFilters;
