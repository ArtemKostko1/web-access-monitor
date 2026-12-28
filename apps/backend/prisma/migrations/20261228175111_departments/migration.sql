CREATE TABLE "departments" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- Preserve existing accounts by assigning them to the agreed initial department.
INSERT INTO "departments" ("name") VALUES ('Центр мониторинга и администрации');
ALTER TABLE "User" ADD COLUMN "departmentId" INTEGER;
UPDATE "User" SET "departmentId" = (SELECT "id" FROM "departments" ORDER BY "id" LIMIT 1);
ALTER TABLE "User" ALTER COLUMN "departmentId" SET NOT NULL;
CREATE INDEX "User_departmentId_username_idx" ON "User"("departmentId", "username");
ALTER TABLE "User" ADD CONSTRAINT "User_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
