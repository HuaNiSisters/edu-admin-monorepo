-- Term names and dates are shared academic-calendar data. Tutors need to see
-- the current term even when no student has enrolled in one of their classes.
BEGIN;

DROP POLICY IF EXISTS tutor_term_scope ON public."Term";

CREATE POLICY tutor_term_schedule_read ON public."Term"
  FOR SELECT TO authenticated
  USING (public.current_app_role() = 'tutor');

COMMIT;
