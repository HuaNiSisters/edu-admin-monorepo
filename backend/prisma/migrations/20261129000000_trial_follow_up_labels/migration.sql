BEGIN;

ALTER TABLE public."Payment" ADD COLUMN is_trial_follow_up boolean NOT NULL DEFAULT false;
ALTER TABLE public."PaymentFollowUp" ADD COLUMN is_trial_follow_up boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.sync_edited_payment_follow_up() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.follow_up_date IS NULL THEN
    DELETE FROM public."PaymentFollowUp"
    WHERE payment_id = NEW.payment_id AND NOT is_completed;
  ELSE
    INSERT INTO public."PaymentFollowUp" (payment_id, due_date, is_trial_follow_up)
    VALUES (NEW.payment_id, NEW.follow_up_date, NEW.is_trial_follow_up)
    ON CONFLICT (payment_id) WHERE NOT is_completed
    DO UPDATE SET due_date = EXCLUDED.due_date,
                  is_trial_follow_up = EXCLUDED.is_trial_follow_up;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER payment_follow_up_after_insert ON public."Payment";
DROP FUNCTION public.create_payment_follow_up();
CREATE TRIGGER payment_follow_up_after_insert
  AFTER INSERT ON public."Payment"
  FOR EACH ROW WHEN (NEW.follow_up_date IS NOT NULL)
  EXECUTE FUNCTION public.sync_edited_payment_follow_up();

DROP TRIGGER payment_follow_up_after_date_change ON public."Payment";
CREATE TRIGGER payment_follow_up_after_date_change
  AFTER UPDATE OF follow_up_date, is_trial_follow_up ON public."Payment"
  FOR EACH ROW WHEN (
    OLD.follow_up_date IS DISTINCT FROM NEW.follow_up_date
    OR OLD.is_trial_follow_up IS DISTINCT FROM NEW.is_trial_follow_up
  )
  EXECUTE FUNCTION public.sync_edited_payment_follow_up();

CREATE OR REPLACE FUNCTION public.reopen_payment_follow_ups(follow_up_ids integer[])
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
    RETURNING payment_id, due_date, is_trial_follow_up
  )
  UPDATE public."Payment" AS payment
  SET follow_up_date = reopened.due_date,
      is_trial_follow_up = reopened.is_trial_follow_up
  FROM reopened
  WHERE payment.payment_id = reopened.payment_id
    AND (
      payment.follow_up_date IS DISTINCT FROM reopened.due_date
      OR payment.is_trial_follow_up IS DISTINCT FROM reopened.is_trial_follow_up
    );
END;
$$;

COMMIT;
