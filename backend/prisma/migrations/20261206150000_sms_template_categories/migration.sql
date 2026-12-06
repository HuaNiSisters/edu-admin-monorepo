BEGIN;

CREATE TYPE "SmsTemplateCategory" AS ENUM ('owing', 'general');

ALTER TABLE "SmsTemplate"
ADD COLUMN "category" "SmsTemplateCategory" NOT NULL DEFAULT 'owing';

COMMIT;
