-- Speed under load: the Shipments list counts the items that are not archived.
-- With many workers at once, this count was the slowest part (it read the whole table).
CREATE INDEX IF NOT EXISTS "Shipment_open_origin_idx" ON "Shipment" ("originBranchId") WHERE archived = false;
CREATE INDEX IF NOT EXISTS "Shipment_open_dest_idx" ON "Shipment" ("destBranchId") WHERE archived = false;
CREATE INDEX IF NOT EXISTS "Shipment_open_created_idx" ON "Shipment" ("createdAt") WHERE archived = false;
