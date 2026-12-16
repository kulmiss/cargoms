-- Each item keeps the sender and receiver names it was saved with.
-- Before, typing a known phone with a new name changed the name on ALL older items of that person.
ALTER TABLE "Shipment" ADD COLUMN "senderName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Shipment" ADD COLUMN "receiverName" TEXT NOT NULL DEFAULT '';
-- Old items: use the name the customer has now (the best we know).
UPDATE "Shipment" s SET "senderName" = c.name FROM "Customer" c WHERE c.id = s."senderId";
UPDATE "Shipment" s SET "receiverName" = c.name FROM "Customer" c WHERE c.id = s."receiverId";
-- Search by name looks at these, so they need search indexes.
CREATE INDEX IF NOT EXISTS "Shipment_senderName_trgm" ON "Shipment" USING gin ("senderName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Shipment_receiverName_trgm" ON "Shipment" USING gin ("receiverName" gin_trgm_ops);
