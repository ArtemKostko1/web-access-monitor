-- Refuse ambiguous existing data instead of merging departments and changing employee associations.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM departments WHERE "deletedAt" IS NULL GROUP BY lower(btrim(name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Duplicate active department names must be resolved before migration';
  END IF;
END $$;

DROP INDEX "departments_active_name_key";

CREATE UNIQUE INDEX "departments_active_name_key"
  ON departments (lower(btrim(name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))) WHERE "deletedAt" IS NULL;
