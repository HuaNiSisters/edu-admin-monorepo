BEGIN;

ALTER TABLE public."Payment"
  ADD COLUMN follow_up_reason text,
  ADD CONSTRAINT payment_other_follow_up_reason CHECK (
    follow_up_date IS NULL OR is_trial_follow_up OR nullif(btrim(follow_up_reason), '') IS NOT NULL
  ) NOT VALID;
ALTER TABLE public."PaymentFollowUp" ADD COLUMN follow_up_reason text;

CREATE OR REPLACE FUNCTION public.sync_edited_payment_follow_up() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.follow_up_date IS NULL THEN
    DELETE FROM public."PaymentFollowUp"
    WHERE payment_id = NEW.payment_id AND NOT is_completed;
  ELSE
    INSERT INTO public."PaymentFollowUp" (payment_id, due_date, is_trial_follow_up, follow_up_reason)
    VALUES (NEW.payment_id, NEW.follow_up_date, NEW.is_trial_follow_up, NEW.follow_up_reason)
    ON CONFLICT (payment_id) WHERE NOT is_completed
    DO UPDATE SET due_date = EXCLUDED.due_date,
                  is_trial_follow_up = EXCLUDED.is_trial_follow_up,
                  follow_up_reason = EXCLUDED.follow_up_reason;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER payment_follow_up_after_date_change ON public."Payment";
CREATE TRIGGER payment_follow_up_after_date_change
  AFTER UPDATE OF follow_up_date, is_trial_follow_up, follow_up_reason ON public."Payment"
  FOR EACH ROW WHEN (
    OLD.follow_up_date IS DISTINCT FROM NEW.follow_up_date OR
    OLD.is_trial_follow_up IS DISTINCT FROM NEW.is_trial_follow_up OR
    OLD.follow_up_reason IS DISTINCT FROM NEW.follow_up_reason
  ) EXECUTE FUNCTION public.sync_edited_payment_follow_up();

COMMIT;
