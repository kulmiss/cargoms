-- When the normal time of a late item ended. The screens count "3 days 4 hours late" from here.
ALTER TABLE "Shipment" ADD COLUMN "normalEndAt" TIMESTAMP(3);
