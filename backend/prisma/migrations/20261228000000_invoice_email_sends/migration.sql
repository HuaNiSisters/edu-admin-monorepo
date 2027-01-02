BEGIN;

CREATE TABLE public."InvoiceEmailSend" (
  request_id uuid PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public."Student"(student_id) ON DELETE CASCADE,
  payment_ids integer[] NOT NULL CHECK (cardinality(payment_ids) > 0),
  recipients text[] NOT NULL CHECK (cardinality(recipients) > 0),
  sender text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'sent')),
  created_by uuid NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  sent_at timestamptz(3),
  provider_id text
);

CREATE INDEX "InvoiceEmailSend_student_id_created_at_idx"
  ON public."InvoiceEmailSend" (student_id, created_at);
ALTER TABLE public."InvoiceEmailSend" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."InvoiceEmailSend" FROM anon, authenticated;
GRANT ALL ON public."InvoiceEmailSend" TO service_role;

COMMIT;
