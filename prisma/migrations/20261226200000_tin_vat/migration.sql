-- TIN and VAT (Settings > TIN and VAT). Each item keeps the numbers of the day it was saved, so old receipts never change.
ALTER TABLE "Shipment" ADD COLUMN "vatPercent" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "Shipment" ADD COLUMN "vat" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "Shipment" ADD COLUMN "tin" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "vatNo" TEXT;
