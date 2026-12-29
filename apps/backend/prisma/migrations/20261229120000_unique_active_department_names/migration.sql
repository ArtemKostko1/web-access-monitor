-- Refuse ambiguous existing data instead of merging departments and changing employee associations.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM departments WHERE "deletedAt" IS NULL GROUP BY lower(btrim(name)) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Duplicate active department names must be resolved before migration';
  END IF;
END $$;

CREATE UNIQUE INDEX "departments_active_name_key"
  ON departments (lower(btrim(name))) WHERE "deletedAt" IS NULL;
