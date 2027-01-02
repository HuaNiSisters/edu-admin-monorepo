BEGIN;

ALTER TABLE public."InvoiceEmailSend"
  ADD COLUMN term_id uuid REFERENCES public."Term"(term_id) ON DELETE CASCADE,
  ADD COLUMN kind text NOT NULL DEFAULT 'invoice' CHECK (kind IN ('invoice', 'receipt'));

UPDATE public."InvoiceEmailSend" AS send
SET term_id = enrolment.term_id
FROM public."Payment" AS payment
JOIN public."Enrolment" AS enrolment ON enrolment.enrolment_id = payment.enrolment_id
WHERE payment.payment_id = ANY(send.payment_ids)
  AND enrolment.student_id = send.student_id;

ALTER TABLE public."InvoiceEmailSend"
  DROP CONSTRAINT "InvoiceEmailSend_payment_ids_check",
  ADD CONSTRAINT "InvoiceEmailSend_document_check" CHECK (
    cardinality(payment_ids) > 0 OR (kind = 'invoice' AND term_id IS NOT NULL)
  );

CREATE INDEX "InvoiceEmailSend_student_id_term_id_kind_idx"
  ON public."InvoiceEmailSend" (student_id, term_id, kind);

COMMIT;
