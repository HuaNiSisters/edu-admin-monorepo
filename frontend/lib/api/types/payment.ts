import { Payment, PaymentWithDetails } from ".";
import { PaymentStatus, PaymentType } from ".";

type GetPaymentsResponse = PaymentWithDetails[];
type GetPaymentTypesResponse = PaymentType[];
type GetPaymentStatusesResponse = PaymentStatus[];
type CreatePaymentDataParams = Omit<Payment, "payment_id" | "follow_up_date" | "is_trial_follow_up" | "credit_count" | "cash_discount_cents" | "trial_start_date" | "trial_end_date" | "follow_up_reason"> &
  Partial<Pick<Payment, "follow_up_date" | "is_trial_follow_up" | "credit_count" | "cash_discount_cents" | "trial_start_date" | "trial_end_date" | "follow_up_reason">>;
type UpdatePaymentDataParams = Partial<Omit<Payment, "payment_id">>;

export type {
  CreatePaymentDataParams,
  GetPaymentStatusesResponse,
  GetPaymentTypesResponse,
  GetPaymentsResponse,
  UpdatePaymentDataParams,
};
