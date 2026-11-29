CREATE TABLE "GradeRolloverRun" (
  "rollover_key" TEXT NOT NULL,
  "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "details" JSONB NOT NULL,
  CONSTRAINT "GradeRolloverRun_pkey" PRIMARY KEY ("rollover_key")
);
