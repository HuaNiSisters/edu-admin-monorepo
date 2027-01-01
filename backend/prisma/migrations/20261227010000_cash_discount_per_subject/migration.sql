BEGIN;

CREATE OR REPLACE FUNCTION public.validate_payment_adjustments() RETURNS trigger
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
    -- Keep older discounts on their original payments when editing them.
    IF TG_OP = 'UPDATE' THEN
      IF OLD.cash_discount_cents = NEW.cash_discount_cents AND
        OLD.enrolment_id = NEW.enrolment_id AND OLD.payment_type = NEW.payment_type AND
        (campus <> 'parramatta' OR subject NOT IN ('biology', 'science')) THEN
        RETURN NEW;
      END IF;
    END IF;
    IF campus <> 'parramatta' OR subject NOT IN ('biology', 'science') THEN
      RAISE EXCEPTION 'Cash discount requires a Parramatta Biology or Science enrolment.';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(student::text || ':' || term::text || ':' || subject, 0));
    IF EXISTS (
      SELECT 1 FROM public."Payment" p
      JOIN public."Enrolment" e ON e.enrolment_id = p.enrolment_id
      JOIN public."ClassTime" c ON c.class_id = e.class_id
      JOIN public."SubjectOffering" s ON s.subject_id = c.offering_id
      WHERE e.student_id = student AND e.term_id = term AND p.cash_discount_cents > 0
        AND s.location::text = 'parramatta' AND lower(trim(s.subject_name)) = subject
        AND p.payment_id <> NEW.payment_id
    ) THEN RAISE EXCEPTION 'Cash discount has already been applied for this subject and term.'; END IF;
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
