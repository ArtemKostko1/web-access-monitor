/*
  Warnings:

  - Added the required column `displayName` to the `resource_domains` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "resource_domains" ADD COLUMN     "displayName" TEXT NOT NULL;
