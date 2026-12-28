"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import PaymentsFilters from "./_components/payments-filters";
import PaymentsList from "./_components/payments-list";
import PaymentsYearVisualisation from "./_components/payments-year-visualisation";
import { LoadingBar } from "@/components/loading-bar";
import { PaymentWithDetails, Term } from "@/lib/api/types";
import { paymentService, termService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";
import { usePaymentFilters } from "./_components/use-payment-filters";
import PaymentsPerLocation from "./_components/payments-location-breakdown";
import { StudentOwing } from "@/lib/api/types/owing";
import { getFilteredOwings, getOwingPaymentCount } from "@/utils/payment-summary";

const PaymentsPage = () => {
  const { run, isPending } = useAsync();
  const [payments, setPayments] = useState<PaymentWithDetails[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [owings, setOwings] = useState<StudentOwing[] | null>(null);

  const fetchPaymentsPageData = useCallback(() => {
    run(async () => {
      const [paymentsData, termsData, owingsData] = await Promise.all([
        paymentService.getPaymentsAsync(),
        termService.getTermsAsync(),
        paymentService.getStudentOwingsAsync().catch(() => null),
      ]);

      setPayments(paymentsData);
      setTerms(termsData);
      setOwings(owingsData);
    });
  }, [run]);

  useEffect(() => {
    fetchPaymentsPageData();
  }, [fetchPaymentsPageData]);

  const paymentFilters = usePaymentFilters(payments);
  const owingSummary = useMemo(() => {
    if (owings === null) return null;
    const matching = getFilteredOwings(owings, paymentFilters.columnFilters, paymentFilters.searchValue,
      new Set(paymentFilters.filteredPayments.map((payment) => payment.enrolment_id)));
    return {
      cents: matching.reduce((total, owing) => total + Math.round(owing.amount_outstanding * 100), 0),
      paymentCount: getOwingPaymentCount(matching, paymentFilters.filteredPayments),
    };
  }, [owings, paymentFilters.columnFilters, paymentFilters.searchValue, paymentFilters.filteredPayments]);

  return (
    <div className="space-y-6">
      <LoadingBar isLoading={isPending} />

      <PaymentsFilters
        payments={payments}
        terms={terms}
        paymentFilters={paymentFilters}
      />

      <PaymentsYearVisualisation
        payments={paymentFilters.filteredPayments}
        owingCents={owingSummary?.cents ?? null}
        owingPaymentCount={owingSummary?.paymentCount ?? null}
      />

      <PaymentsPerLocation payments={paymentFilters.filteredPayments} />

      <PaymentsList payments={payments} paymentFilters={paymentFilters} />
    </div>
  );
};

export default PaymentsPage;
