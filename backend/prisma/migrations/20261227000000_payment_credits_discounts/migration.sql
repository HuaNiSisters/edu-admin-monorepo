BEGIN;

ALTER TABLE public."Payment"
  ADD COLUMN credit_count integer NOT NULL DEFAULT 0 CHECK (credit_count BETWEEN 0 AND 2),
  ADD COLUMN cash_discount_cents integer NOT NULL DEFAULT 0 CHECK (cash_discount_cents IN (0, 2000));

-- Serialize cash discounts for a student and term so concurrent payments cannot claim it twice.
CREATE FUNCTION public.validate_payment_adjustments() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  student uuid;
  term uuid;
  campus text;
  subject text;
BEGIN
  IF NEW.credit_count = 0 AND NEW.cash_discount_cents = 0 THEN RETURN NEW; END IF;

  SELECT e.student_id, e.term_id, s.location::text, lower(trim(s.subject_name))
    INTO student, term, campus, subject
    FROM public."Enrolment" e
    JOIN public."ClassTime" c ON c.class_id = e.class_id
    JOIN public."SubjectOffering" s ON s.subject_id = c.offering_id
    WHERE e.enrolment_id = NEW.enrolment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Enrolment not found.'; END IF;

  IF NEW.credit_count > 0 AND (campus = 'parramatta' OR
    (campus = 'cabramatta_and_canley_vale' AND subject = 'biology')) THEN
    RAISE EXCEPTION 'Credits are unavailable for this class.';
  END IF;

  IF NEW.cash_discount_cents > 0 THEN
    IF NEW.payment_type::text <> 'cash' THEN
      RAISE EXCEPTION 'Cash discount requires a cash payment.';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(student::text || ':' || term::text, 0));
    IF NOT EXISTS (
      SELECT 1 FROM public."Enrolment" e
      JOIN public."ClassTime" c ON c.class_id = e.class_id
      JOIN public."SubjectOffering" s ON s.subject_id = c.offering_id
      WHERE e.student_id = student AND e.term_id = term AND e.status = 'active'
        AND s.location = 'parramatta' AND lower(trim(s.subject_name)) IN ('biology', 'science')
    ) THEN RAISE EXCEPTION 'Student is not eligible for the cash discount.'; END IF;
    IF EXISTS (
      SELECT 1 FROM public."Payment" p JOIN public."Enrolment" e ON e.enrolment_id = p.enrolment_id
      WHERE e.student_id = student AND e.term_id = term AND p.cash_discount_cents > 0
        AND p.payment_id <> NEW.payment_id
    ) THEN RAISE EXCEPTION 'Cash discount has already been applied for this term.'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER validate_payment_adjustments
  BEFORE INSERT OR UPDATE OF enrolment_id, payment_type, credit_count, cash_discount_cents
  ON public."Payment" FOR EACH ROW EXECUTE FUNCTION public.validate_payment_adjustments();
REVOKE ALL ON FUNCTION public.validate_payment_adjustments() FROM PUBLIC;
COMMIT;
