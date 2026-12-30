-- CreateTable
CREATE TABLE "resource_domains" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "resource_domains_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "resource_domains" ADD CONSTRAINT "resource_domains_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "resource_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "resource_domains_active_name_key" ON "resource_domains" ("name") WHERE "deletedAt" IS NULL;
