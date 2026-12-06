BEGIN;

CREATE TABLE "StudentSmsSend" (
  "student_id" UUID NOT NULL,
  "term_id" UUID NOT NULL,
  "template_id" UUID NOT NULL,
  "phone_number" TEXT NOT NULL,
  "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StudentSmsSend_pkey"
    PRIMARY KEY ("student_id", "term_id", "template_id", "phone_number"),
  CONSTRAINT "StudentSmsSend_student_id_fkey"
    FOREIGN KEY ("student_id") REFERENCES "Student"("student_id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StudentSmsSend_term_id_fkey"
    FOREIGN KEY ("term_id") REFERENCES "Term"("term_id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StudentSmsSend_template_id_fkey"
    FOREIGN KEY ("template_id") REFERENCES "SmsTemplate"("sms_template_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "StudentSmsSend_term_id_idx" ON "StudentSmsSend"("term_id");

COMMIT;
