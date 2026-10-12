/*
  Warnings:

  - You are about to drop the column `path` on the `StoredFile` table. All the data in the column will be lost.
  - Added the required column `bytes` to the `StoredFile` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "StoredFile" DROP COLUMN "path",
ADD COLUMN     "bytes" BYTEA NOT NULL;
