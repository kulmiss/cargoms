-- Drivers carry batches to and from the airport
ALTER TABLE "Batch" ADD COLUMN "awbPhotoUrl" TEXT;
ALTER TABLE "Batch" ADD COLUMN "driverOutId" TEXT;
ALTER TABLE "Batch" ADD COLUMN "driverInId" TEXT;
CREATE INDEX "Batch_driverOutId_idx" ON "Batch"("driverOutId");
CREATE INDEX "Batch_driverInId_idx" ON "Batch"("driverInId");

-- The "Flying" step is removed. Batches and items that were "Flying" are now "At airport".
UPDATE "Batch" SET status = 'AT_AIRPORT' WHERE status = 'FLYING';
UPDATE "Shipment" SET status = 'AT_AIRPORT' WHERE status = 'FLYING';
