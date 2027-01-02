BEGIN;

ALTER TABLE public."Payment"
  ADD COLUMN trial_start_date date,
  ADD COLUMN trial_end_date date,
  ADD CONSTRAINT payment_trial_dates_required CHECK (
    NOT is_trial_follow_up OR (
      trial_start_date IS NOT NULL AND trial_end_date IS NOT NULL
      AND trial_end_date >= trial_start_date
    )
  ) NOT VALID;

-- Existing trials may lack dates. Validate the constraint after those records are updated.
COMMIT;
