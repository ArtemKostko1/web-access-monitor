-- Assign stable numeric IDs while preserving users and their refresh-session links.
ALTER TYPE "Role" RENAME TO "RoleCode";
CREATE TABLE "Role" (
  "id" SERIAL NOT NULL,
  "code" "RoleCode" NOT NULL,
  CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Role_code_key" ON "Role"("code");
INSERT INTO "Role" ("code") VALUES ('ADMIN'), ('ANALYST'), ('EMPLOYEE');
ALTER TABLE "User" ADD COLUMN "newId" SERIAL, ADD COLUMN "roleId" INTEGER;
UPDATE "User" SET "roleId" = "Role"."id" FROM "Role" WHERE "User"."role" = "Role"."code";
ALTER TABLE "User" ALTER COLUMN "roleId" SET NOT NULL;
ALTER TABLE "RefreshSession" ADD COLUMN "newUserId" INTEGER;
UPDATE "RefreshSession" SET "newUserId" = "User"."newId" FROM "User" WHERE "RefreshSession"."userId" = "User"."id";
ALTER TABLE "RefreshSession" ALTER COLUMN "newUserId" SET NOT NULL;
ALTER TABLE "RefreshSession" DROP CONSTRAINT "RefreshSession_userId_fkey";
DROP INDEX "RefreshSession_userId_idx";
ALTER TABLE "User" DROP CONSTRAINT "User_pkey";
ALTER TABLE "User" DROP COLUMN "id", DROP COLUMN "role";
ALTER TABLE "User" RENAME COLUMN "newId" TO "id";
ALTER TABLE "User" ADD CONSTRAINT "User_pkey" PRIMARY KEY ("id");
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RefreshSession" DROP COLUMN "userId";
ALTER TABLE "RefreshSession" RENAME COLUMN "newUserId" TO "userId";
CREATE INDEX "RefreshSession_userId_idx" ON "RefreshSession"("userId");
ALTER TABLE "RefreshSession" ADD CONSTRAINT "RefreshSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
