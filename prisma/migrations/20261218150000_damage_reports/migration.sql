-- Damage reports: a worker reports damaged boxes with photos, the owner decides.

-- CreateTable
CREATE TABLE "DamageReport" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "boxNumbers" INTEGER[],
    "note" TEXT NOT NULL,
    "photos" TEXT[],
    "step" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "decision" TEXT,
    "amount" DECIMAL(14,2),
    "currency" TEXT,
    "answerNote" TEXT NOT NULL DEFAULT '',
    "reportedById" TEXT NOT NULL,
    "reportedByName" TEXT NOT NULL,
    "answeredBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),

    CONSTRAINT "DamageReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DamageReport_status_createdAt_idx" ON "DamageReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DamageReport_branchId_createdAt_idx" ON "DamageReport"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "DamageReport_shipmentId_idx" ON "DamageReport"("shipmentId");

-- CreateIndex
CREATE INDEX "DamageReport_createdAt_idx" ON "DamageReport"("createdAt");

-- AddForeignKey
ALTER TABLE "DamageReport" ADD CONSTRAINT "DamageReport_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Give the new damage rights to the ready-made roles that already exist (the seed does not change them).
UPDATE "Role" SET "permissions" = array(SELECT DISTINCT unnest("permissions" || ARRAY['damage.report','damage.decide']))
  WHERE "key" IN ('owner', 'super_admin');
UPDATE "Role" SET "permissions" = array(SELECT DISTINCT unnest("permissions" || ARRAY['damage.report']))
  WHERE "key" IN ('branch_manager', 'counter_worker');
