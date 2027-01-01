"use client";

import { useMemo } from "react";
import { Banknote, Landmark, WalletCards } from "lucide-react";
import { PaymentWithDetails } from "@/lib/api/types";

const currencyFormatter = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const formatCurrency = (value: number) => currencyFormatter.format(value);
const PAID_COLOR = "#43877e";
const OWING_COLOR = "#d39a51";

type PaymentsYearVisualisationProps = {
  payments: PaymentWithDetails[];
  owingCents: number | null;
  owingPaymentCount: number | null;
};

const PaymentsYearVisualisation = ({
  payments,
  owingCents,
  owingPaymentCount,
}: PaymentsYearVisualisationProps) => {
  const totals = useMemo(() => {
    const byType = payments.reduce(
      (summary, payment) => {
        summary[payment.payment_type] += Number(payment.amount_paid ?? 0);
        return summary;
      },
      {
        cash: 0,
        bank_transfer: 0,
        other: 0,
      },
    );

    const total = byType.cash + byType.bank_transfer + byType.other;

    return {
      byType,
      total,
      count: payments.length,
    };
  }, [payments]);

  const statRows = [
    {
      type: "cash",
      label: "Cash",
      amount: totals.byType.cash,
      icon: Banknote,
    },
    {
      type: "bank_transfer",
      label: "Bank Transfer",
      amount: totals.byType.bank_transfer,
      icon: Landmark,
    },
    {
      type: "other",
      label: "Other",
      amount: totals.byType.other,
      icon: WalletCards,
    },
  ];

  const paidCents = Math.max(0, Math.round(totals.total * 100));
  const totalCents = paidCents + Math.max(0, owingCents ?? 0);
  const paidShare = totalCents > 0 ? (paidCents / totalCents) * 100 : 0;
  const paidPercentage = Math.round(paidShare * 10) / 10;
  const owingPercentage = totalCents > 0 ? Math.round((100 - paidPercentage) * 10) / 10 : 0;

  return (
    <section className="space-y-4 rounded-md border bg-primary-foreground p-4">
      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-md border p-3">
          <div className="text-sm text-muted-foreground">Total received</div>
          <div className="mt-2 text-2xl font-semibold">
            {formatCurrency(totals.total)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {totals.count} payment{totals.count === 1 ? "" : "s"}
          </div>
        </div>

        {statRows.map((row) => {
          const numberOfPayments = payments.filter(
            (payment) => payment.payment_type === row.type,
          ).length;

          const percentage =
            totals.total > 0
              ? Math.round((row.amount / totals.total) * 100)
              : 0;

          const Icon = row.icon;

          return (
            <div key={row.type} className="rounded-md border p-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Icon className="size-4" />
                {row.label}
              </div>
              <div className="mt-2 text-xl font-semibold">
                {formatCurrency(row.amount)}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {numberOfPayments} payments · {percentage}%
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-5 rounded-md border p-4">
        <div
          role="img"
          aria-label={owingCents === null ? "Owing breakdown unavailable" : `Paid ${paidPercentage.toFixed(1)}%, owing ${owingPercentage.toFixed(1)}%`}
          className="size-28 shrink-0 rounded-full border"
          style={{ background: owingCents === null || totalCents === 0
            ? "var(--muted)"
            : `conic-gradient(${PAID_COLOR} 0% ${paidShare}%, ${OWING_COLOR} ${paidShare}% 100%)` }}
        />
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <div className="text-sm text-muted-foreground">Total owing</div>
            <div className="mt-1 text-2xl font-semibold">
              {owingCents === null ? "Unavailable" : formatCurrency(owingCents / 100)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {owingPaymentCount === null ? "Payment count unavailable" :
                `${owingPaymentCount} payment${owingPaymentCount === 1 ? "" : "s"} owing out of ${totals.count} payment${totals.count === 1 ? "" : "s"}`}
            </div>
          </div>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              { label: "Paid", color: PAID_COLOR, amount: totals.total, percentage: paidPercentage },
              { label: "Owing", color: OWING_COLOR, amount: owingCents === null ? null : owingCents / 100, percentage: owingPercentage },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
                <span className="font-medium">{item.label}</span>
                <span>{item.amount === null ? "—" : formatCurrency(item.amount)}</span>
                <span className="text-muted-foreground">{owingCents === null ? "" : `${item.percentage.toFixed(1)}%`}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default PaymentsYearVisualisation;
