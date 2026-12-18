-- Simpler branch supplies: two kinds of items, and no "we got them" step.
ALTER TABLE "SupplyItem" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'SHIPMENT';

-- Supplies the owner sent before this change and the branch did not confirm yet: add them to the branch now.
INSERT INTO "SupplyStock" ("itemId", "branchId", "count", "updatedAt")
  SELECT (l->>'itemId'), s."branchId", 0, now() FROM "SupplySend" s, jsonb_array_elements(s."lines") l WHERE s."status" = 'ON_THE_WAY'
  ON CONFLICT DO NOTHING;
UPDATE "SupplyStock" st SET "count" = st."count" + x.qty, "updatedAt" = now()
  FROM (SELECT (l->>'itemId') AS "itemId", s."branchId", SUM((l->>'qty')::int) AS qty FROM "SupplySend" s, jsonb_array_elements(s."lines") l WHERE s."status" = 'ON_THE_WAY' GROUP BY 1, 2) x
  WHERE st."itemId" = x."itemId" AND st."branchId" = x."branchId";
INSERT INTO "SupplyMove" ("id", "itemId", "branchId", "kind", "qty", "countAfter", "reason", "sendId", "userName", "at")
  SELECT 'mig_' || s."id" || '_' || (l->>'itemId'), (l->>'itemId'), s."branchId", 'GOT', (l->>'qty')::int,
         (SELECT "count" FROM "SupplyStock" WHERE "itemId" = (l->>'itemId') AND "branchId" = s."branchId"), 'Sent by the owner', s."id", s."sentByName", now()
  FROM "SupplySend" s, jsonb_array_elements(s."lines") l WHERE s."status" = 'ON_THE_WAY';
UPDATE "SupplySend" SET "status" = 'GOT', "gotAt" = now() WHERE "status" = 'ON_THE_WAY';

-- The "we got them" right is gone.
UPDATE "Role" SET "permissions" = array_remove("permissions", 'supplies.receive');
