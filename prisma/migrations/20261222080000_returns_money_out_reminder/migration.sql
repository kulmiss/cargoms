-- 1. The trip back of a returned item is its own shipment (returnOfId = the item it brings back).
-- 2. Branch money out: costs and money taken to the bank.
-- 3. One "please pick up" reminder for each item (remindedAt).

-- CreateEnum
CREATE TYPE "MoneyOutKind" AS ENUM ('COST', 'BANK');

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "remindedAt" TIMESTAMP(3),
ADD COLUMN     "returnOfId" TEXT;

-- CreateTable
CREATE TABLE "MoneyOut" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "kind" "MoneyOutKind" NOT NULL,
    "what" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "paymentTypeId" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "photoUrl" TEXT,
    "formKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "removedBy" TEXT,
    "removedReason" TEXT,

    CONSTRAINT "MoneyOut_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MoneyOut_formKey_key" ON "MoneyOut"("formKey");

-- CreateIndex
CREATE INDEX "MoneyOut_branchId_dayKey_idx" ON "MoneyOut"("branchId", "dayKey");

-- CreateIndex
CREATE INDEX "MoneyOut_dayKey_idx" ON "MoneyOut"("dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_returnOfId_key" ON "Shipment"("returnOfId");

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_returnOfId_fkey" FOREIGN KEY ("returnOfId") REFERENCES "Shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyOut" ADD CONSTRAINT "MoneyOut_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyOut" ADD CONSTRAINT "MoneyOut_paymentTypeId_fkey" FOREIGN KEY ("paymentTypeId") REFERENCES "PaymentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- An amount is always more than 0.
ALTER TABLE "MoneyOut" ADD CONSTRAINT "MoneyOut_amount_ok" CHECK ("amount" > 0);

-- Give the new rights to the ready-made roles that already exist (the seed does not change them).
UPDATE "Role" SET "permissions" = array(SELECT DISTINCT unnest("permissions" || ARRAY['moneyout.view', 'moneyout.add']))
  WHERE "key" IN ('owner', 'super_admin', 'branch_manager');
