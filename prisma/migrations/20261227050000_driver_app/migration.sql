-- The driver app.
-- Two more scans of the driver: taken from the sending branch, and given to the pickup branch.
ALTER TABLE "Box" ADD COLUMN "takenAt" TIMESTAMP(3), ADD COLUMN "givenAt" TIMESTAMP(3);
-- A scan made without internet comes later. "at" = when it was made, "savedAt" = when it came here (empty = at once).
ALTER TABLE "Scan" ADD COLUMN "savedAt" TIMESTAMP(3);
-- A login in the driver app has no auto logout (the app asks for its PIN).
ALTER TABLE "Session" ADD COLUMN "app" BOOLEAN NOT NULL DEFAULT false;
-- An alert for one person (a driver).
ALTER TABLE "Alert" ADD COLUMN "userId" TEXT;
CREATE INDEX "Alert_userId_createdAt_idx" ON "Alert"("userId", "createdAt");
-- A driver tells the branch: a box is lost, or the trip is late.
CREATE TABLE "DriverReport" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "boxCode" TEXT,
    "destBranchId" TEXT,
    "note" TEXT NOT NULL,
    "photos" TEXT[],
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DriverReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DriverReport_batchId_idx" ON "DriverReport"("batchId");
ALTER TABLE "DriverReport" ADD CONSTRAINT "DriverReport_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
