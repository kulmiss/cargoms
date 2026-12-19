-- Customer loyalty rewards: every Xth shipment of a sender gets a discount (the level decides the %).

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "loyaltyCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "loyaltyUsed" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN "loyaltyNo" INTEGER,
ADD COLUMN "loyaltyLevel" TEXT,
ADD COLUMN "loyaltyColor" TEXT,
ADD COLUMN "loyaltyPercent" INTEGER,
ADD COLUMN "loyaltyDiscount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN "loyaltyUsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "loyaltyRemoved" TEXT,
ADD COLUMN "loyaltyRemovedBy" TEXT;

-- The numbers can never go below 0.
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_loyalty_not_negative" CHECK ("loyaltyCount" >= 0 AND "loyaltyUsed" >= 0);
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_loyalty_discount_ok" CHECK ("loyaltyDiscount" >= 0 AND ("loyaltyPercent" IS NULL OR ("loyaltyPercent" >= 0 AND "loyaltyPercent" <= 50)));

-- Give the new "Remove loyalty discount" right to the ready-made roles that already exist (the seed does not change them).
UPDATE "Role" SET "permissions" = array(SELECT DISTINCT unnest("permissions" || ARRAY['loyalty.remove']))
  WHERE "key" IN ('owner', 'super_admin', 'branch_manager');

-- CreateIndex (sort customers by loyalty count)
CREATE INDEX "Customer_loyaltyCount_idx" ON "Customer"("loyaltyCount");
