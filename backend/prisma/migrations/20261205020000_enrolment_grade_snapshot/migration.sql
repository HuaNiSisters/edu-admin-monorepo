-- Preserve each enrolment's grade while a class advances to a new offering.
BEGIN;

SET LOCAL search_path = public, extensions;

ALTER TABLE public."Enrolment"
ADD COLUMN "grade_at_enrolment" INTEGER;

UPDATE public."Enrolment" e
SET "grade_at_enrolment" = so.grade
FROM public."ClassTime" ct
JOIN public."SubjectOffering" so ON so.subject_id = ct.offering_id
WHERE ct.class_id = e.class_id;

ALTER TABLE public."Enrolment"
ALTER COLUMN "grade_at_enrolment" SET NOT NULL;

ALTER TABLE public."Enrolment"
ALTER COLUMN "grade_at_enrolment" SET DEFAULT 0;

CREATE OR REPLACE FUNCTION public.capture_enrolment_grade()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  SELECT so.grade
  INTO NEW."grade_at_enrolment"
  FROM public."ClassTime" ct
  JOIN public."SubjectOffering" so ON so.subject_id = ct.offering_id
  WHERE ct.class_id = NEW.class_id;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER "Enrolment_capture_grade"
BEFORE INSERT OR UPDATE OF "class_id" ON public."Enrolment"
FOR EACH ROW
EXECUTE FUNCTION public.capture_enrolment_grade();

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Student_search_full_name_trgm_idx"
  ON public."Student" USING GIN (
    lower(first_name || ' ' || last_name) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS "Student_search_email_trgm_idx"
  ON public."Student" USING GIN (lower(COALESCE(email, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Student_search_phone_digits_trgm_idx"
  ON public."Student" USING GIN (
    regexp_replace(COALESCE(student_mobile, ''), '[^0-9]', '', 'g') gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS "Parent_search_full_name_trgm_idx"
  ON public."Parent" USING GIN (
    lower(first_name || ' ' || last_name) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS "Parent_search_phone_digits_trgm_idx"
  ON public."Parent" USING GIN (
    regexp_replace(COALESCE(parent_mobile, ''), '[^0-9]', '', 'g') gin_trgm_ops
  );

CREATE OR REPLACE FUNCTION public.search_students(
  search_query TEXT,
  status_filter public."StudentStatus" DEFAULT 'active'
)
RETURNS TABLE (
  student_id UUID,
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  student_mobile TEXT,
  status public."StudentStatus",
  gender public."Gender",
  grade_at_school INT,
  school TEXT,
  parents JSONB,
  recent_term JSONB,
  recent_enrolments JSONB
)
LANGUAGE SQL
STABLE
SET search_path = public, pg_temp
AS $function$
WITH search_input AS (
  SELECT
    NULLIF(
      btrim(regexp_replace(lower(COALESCE(search_query, '')), '\s+', ' ', 'g')),
      ''
    ) AS normalized_query,
    string_to_array(
      NULLIF(
        btrim(regexp_replace(lower(COALESCE(search_query, '')), '\s+', ' ', 'g')),
        ''
      ),
      ' '
    ) AS query_tokens
),
search_tokens AS (
  SELECT
    token.value,
    '%' || replace(
      replace(
        replace(token.value, E'\\', E'\\\\'),
        '%', E'\\%'
      ),
      '_', E'\\_'
    ) || '%' AS like_pattern,
    regexp_replace(token.value, '[^0-9]', '', 'g') AS phone_digits
  FROM search_input q
  CROSS JOIN LATERAL unnest(q.query_tokens) AS token(value)
),
matched_students AS (
  SELECT s.*
  FROM public."Student" s
  CROSS JOIN search_input q
  WHERE q.normalized_query IS NOT NULL
    AND (status_filter IS NULL OR s.status = status_filter)
    AND NOT EXISTS (
      SELECT 1
      FROM search_tokens token
      WHERE NOT (
        lower(s.first_name || ' ' || s.last_name)
          LIKE token.like_pattern ESCAPE E'\\'
        OR lower(COALESCE(s.email, ''))
          LIKE token.like_pattern ESCAPE E'\\'
        OR (
          token.value ~ '^[0-9()+./-]+$'
          AND token.phone_digits <> ''
          AND regexp_replace(COALESCE(s.student_mobile, ''), '[^0-9]', '', 'g')
            LIKE '%' || token.phone_digits || '%' ESCAPE E'\\'
        )
        OR EXISTS (
          SELECT 1
          FROM public."StudentParent" sp
          JOIN public."Parent" p ON p.parent_id = sp.parent_id
          WHERE sp.student_id = s.student_id
            AND (
              lower(p.first_name || ' ' || p.last_name)
                LIKE token.like_pattern ESCAPE E'\\'
              OR (
                token.value ~ '^[0-9()+./-]+$'
                AND token.phone_digits <> ''
                AND regexp_replace(COALESCE(p.parent_mobile, ''), '[^0-9]', '', 'g')
                  LIKE '%' || token.phone_digits || '%' ESCAPE E'\\'
              )
            )
        )
      )
    )
),
parent_lists AS (
  SELECT
    sp.student_id,
    jsonb_agg(
      jsonb_build_object(
        'parent_id', p.parent_id,
        'first_name', p.first_name,
        'parent_mobile', p.parent_mobile
      )
      ORDER BY p.first_name, p.last_name, p.parent_id
    ) AS parents
  FROM public."StudentParent" sp
  JOIN public."Parent" p ON p.parent_id = sp.parent_id
  JOIN matched_students ms ON ms.student_id = sp.student_id
  GROUP BY sp.student_id
),
latest_terms AS (
  SELECT DISTINCT ON (e.student_id)
    e.student_id,
    t.term_id,
    t.name,
    t.year,
    t.start_date,
    t.end_date
  FROM public."Enrolment" e
  JOIN public."Term" t ON t.term_id = e.term_id
  JOIN matched_students ms ON ms.student_id = e.student_id
  ORDER BY
    e.student_id,
    t.start_date DESC,
    t.year DESC,
    t.name DESC,
    e.enrolment_date DESC,
    e.enrolment_id DESC
)
SELECT
  ms.student_id,
  ms.first_name,
  ms.last_name,
  ms.email,
  ms.student_mobile,
  ms.status,
  ms.gender,
  ms.grade_at_school,
  ms.school,
  COALESCE(pl.parents, '[]'::JSONB) AS parents,
  CASE
    WHEN lt.term_id IS NULL THEN NULL
    ELSE jsonb_build_object(
      'term_id', lt.term_id,
      'name', lt.name,
      'year', lt.year,
      'start_date', lt.start_date,
      'end_date', lt.end_date
    )
  END AS recent_term,
  COALESCE(recent_enrolments.enrolments, '[]'::JSONB) AS recent_enrolments
FROM matched_students ms
CROSS JOIN search_input q
LEFT JOIN parent_lists pl ON pl.student_id = ms.student_id
LEFT JOIN latest_terms lt ON lt.student_id = ms.student_id
LEFT JOIN LATERAL (
  SELECT jsonb_agg(
    enrolment_row.enrolment_json
    ORDER BY enrolment_row.enrolment_date DESC, enrolment_row.enrolment_id DESC
  ) AS enrolments
  FROM (
    SELECT
      e.enrolment_id,
      e.enrolment_date,
      jsonb_build_object(
        'enrolment_id', e.enrolment_id,
        'student_id', e.student_id,
        'class_id', e.class_id,
        'term_id', e.term_id,
        'enrolment_date', e.enrolment_date,
        'status', e.status,
        'ClassTime', jsonb_build_object(
          'class_id', ct.class_id,
          'offering_id', ct.offering_id,
          'tutor_id', ct.tutor_id,
          'day_of_week', ct.day_of_week,
          'start_time', ct.start_time,
          'end_time', ct.end_time,
          'capacity', ct.capacity,
          'active', ct.active,
          'SubjectOffering', jsonb_build_object(
            'subject_id', so.subject_id,
            'subject_name', so.subject_name,
            'grade', e.grade_at_enrolment,
            'location', so.location,
            'price_per_term', so.price_per_term,
            'tutorTutor_id', so."tutorTutor_id"
          ),
          'Tutor', CASE
            WHEN tu.tutor_id IS NULL THEN NULL
            ELSE jsonb_build_object(
              'tutor_id', tu.tutor_id,
              'first_name', tu.first_name,
              'last_name', tu.last_name
            )
          END
        ),
        'Term', jsonb_build_object(
          'term_id', lt.term_id,
          'name', lt.name,
          'year', lt.year,
          'start_date', lt.start_date,
          'end_date', lt.end_date
        ),
        'latest_payment', CASE
          WHEN payment.payment_id IS NULL THEN NULL
          ELSE jsonb_build_object(
            'amount_paid', payment.amount_paid,
            'amount_due', payment.amount_due,
            'payment_date', payment.payment_date,
            'notes', payment.notes,
            'status', payment.status
          )
        END
      ) AS enrolment_json
    FROM public."Enrolment" e
    JOIN public."ClassTime" ct ON ct.class_id = e.class_id
    JOIN public."SubjectOffering" so ON so.subject_id = ct.offering_id
    LEFT JOIN public."Tutor" tu ON tu.tutor_id = ct.tutor_id
    LEFT JOIN LATERAL (
      SELECT
        pay.payment_id,
        pay.amount_paid,
        pay.amount_due,
        pay.payment_date,
        pay.notes,
        pay.status
      FROM public."Payment" pay
      WHERE pay.enrolment_id = e.enrolment_id
      ORDER BY pay.payment_date DESC NULLS LAST, pay.payment_id DESC
      LIMIT 1
    ) payment ON TRUE
    WHERE e.student_id = ms.student_id
      AND e.term_id = lt.term_id
  ) enrolment_row
) recent_enrolments ON TRUE
ORDER BY
  CASE
    WHEN lower(concat_ws(' ', NULLIF(ms.first_name, ''), NULLIF(ms.last_name, ''))) = q.normalized_query THEN 0
    WHEN lower(COALESCE(ms.email, '')) = q.normalized_query THEN 1
    WHEN NULLIF(regexp_replace(q.normalized_query, '[^0-9]', '', 'g'), '') IS NOT NULL
      AND regexp_replace(COALESCE(ms.student_mobile, ''), '[^0-9]', '', 'g') =
        regexp_replace(q.normalized_query, '[^0-9]', '', 'g') THEN 2
    ELSE 3
  END,
  lower(ms.last_name),
  lower(ms.first_name),
  ms.student_id;
$function$;

REVOKE ALL ON FUNCTION public.search_students(TEXT, public."StudentStatus") FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_students(TEXT, public."StudentStatus") TO authenticated;

COMMIT;
