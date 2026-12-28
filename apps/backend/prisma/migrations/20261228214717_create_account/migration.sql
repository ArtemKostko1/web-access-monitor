ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "fullName" TEXT,
ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

UPDATE "User" SET "fullName" = "username";
ALTER TABLE "User" ALTER COLUMN "fullName" SET NOT NULL;
