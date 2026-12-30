-- CreateTable
CREATE TABLE "resource_categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "resource_categories_pkey" PRIMARY KEY ("id")
);

-- Active names are unique after case folding and trimming the same whitespace as JavaScript.
CREATE UNIQUE INDEX "resource_categories_active_name_key" ON "resource_categories"
  (lower(btrim(name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))) WHERE "deletedAt" IS NULL;
INSERT INTO "resource_categories" (name, "isSystem") VALUES ('Не определено', true);
