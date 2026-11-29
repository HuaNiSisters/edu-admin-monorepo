BEGIN;

CREATE FUNCTION public.reopen_payment_follow_ups(follow_up_ids integer[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF COALESCE(public.current_app_role(), '') NOT IN ('admin', 'reception') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  -- Lock payments before updating their tasks, matching the payment edit path.
  PERFORM payment.payment_id
  FROM public."Payment" AS payment
  WHERE payment.payment_id IN (
    SELECT task.payment_id
    FROM public."PaymentFollowUp" AS task
    WHERE task.follow_up_id = ANY(follow_up_ids)
  )
  ORDER BY payment.payment_id
  FOR UPDATE;

  WITH reopened AS (
    UPDATE public."PaymentFollowUp"
    SET is_completed = false
    WHERE follow_up_id = ANY(follow_up_ids) AND is_completed
    RETURNING payment_id, due_date
  )
  UPDATE public."Payment" AS payment
  SET follow_up_date = reopened.due_date
  FROM reopened
  WHERE payment.payment_id = reopened.payment_id
    AND payment.follow_up_date IS DISTINCT FROM reopened.due_date;
END;
$$;

REVOKE ALL ON FUNCTION public.reopen_payment_follow_ups(integer[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_payment_follow_ups(integer[]) TO authenticated;

COMMIT;
