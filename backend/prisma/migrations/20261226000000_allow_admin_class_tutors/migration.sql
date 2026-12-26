-- Admins can teach classes while retaining their administrator account role.
-- Keep private employee details out of the class picker response.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_teaching_tutors() RETURNS SETOF public."Tutor"
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF coalesce(public.current_app_role(), '') NOT IN ('admin', 'reception') THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  RETURN QUERY SELECT t.* FROM public."Tutor" t
    LEFT JOIN public."TutorDetails" d ON d.tutor_id = t.tutor_id
    WHERE coalesce(d.job, 'tutor') IN ('tutor', 'admin')
    ORDER BY t.first_name, t.last_name;
END
$$;

REVOKE ALL ON FUNCTION public.get_teaching_tutors() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_teaching_tutors() TO authenticated;

COMMIT;
