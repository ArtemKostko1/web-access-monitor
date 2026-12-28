-- Add role names without losing existing role records or user associations.
ALTER TABLE "Role" ADD COLUMN "title" TEXT;
UPDATE "Role" SET "title" = CASE "code"
  WHEN 'ADMIN' THEN 'Администратор'
  WHEN 'ANALYST' THEN 'Аналитик'
  WHEN 'EMPLOYEE' THEN 'Сотрудник'
END;
ALTER TABLE "Role" ALTER COLUMN "title" SET NOT NULL;
