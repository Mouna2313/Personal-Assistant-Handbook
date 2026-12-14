-- AlterTable
ALTER TABLE "Debt" ADD COLUMN "parentId" TEXT;

-- CreateIndex
CREATE INDEX "Debt_parentId_idx" ON "Debt"("parentId");

-- AddForeignKey
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Debt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
