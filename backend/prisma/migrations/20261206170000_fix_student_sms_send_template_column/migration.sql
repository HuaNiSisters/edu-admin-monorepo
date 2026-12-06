-- Earlier deployments created this column as sms_template_id. The current
-- Prisma model uses template_id, so rename it in place and preserve its key/FK.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'StudentSmsSend'
      AND column_name = 'sms_template_id'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'StudentSmsSend'
      AND column_name = 'template_id'
  ) THEN
    ALTER TABLE public."StudentSmsSend" RENAME COLUMN "sms_template_id" TO "template_id";
  END IF;
END $$;
