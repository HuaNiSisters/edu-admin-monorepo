CREATE TABLE "ClassTerm" (
    "class_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,

    CONSTRAINT "ClassTerm_pkey" PRIMARY KEY ("class_id", "term_id")
);

CREATE INDEX "ClassTerm_term_id_idx" ON "ClassTerm"("term_id");

ALTER TABLE "ClassTerm"
ADD CONSTRAINT "ClassTerm_class_id_fkey"
FOREIGN KEY ("class_id") REFERENCES "ClassTime"("class_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ClassTerm"
ADD CONSTRAINT "ClassTerm_term_id_fkey"
FOREIGN KEY ("term_id") REFERENCES "Term"("term_id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "ClassTerm" ("class_id", "term_id")
SELECT DISTINCT "class_id", "term_id"
FROM "Enrolment"
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.track_class_term_from_enrolment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public."ClassTerm" ("class_id", "term_id")
  VALUES (NEW."class_id", NEW."term_id")
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Enrolment_track_class_term"
AFTER INSERT OR UPDATE OF "class_id", "term_id" ON public."Enrolment"
FOR EACH ROW
EXECUTE FUNCTION public.track_class_term_from_enrolment();
