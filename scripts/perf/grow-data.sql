-- Makes the TEST database big (about 100 copies of the demo items), to find slow pages.
-- Run only on a test database:  psql "$PERF_DATABASE_URL" -v copies=100 -f scripts/perf/grow-data.sql
\set ON_ERROR_STOP on
BEGIN;
-- more customers (each copy gets its own people)
INSERT INTO "Customer" (id, phone, name, "createdAt", "updatedAt")
SELECT c.id || '_' || g, c.phone || lpad(g::text, 3, '0'), c.name || ' ' || g, c."createdAt", c."updatedAt"
FROM "Customer" c CROSS JOIN generate_series(1, :copies) g;

INSERT INTO "Shipment" (id, code, status, "originBranchId", "destBranchId", "fromCityId", "toCityId", "senderId", "receiverId", payer, currency, subtotal, discount, "discountReason", total, paid, note, warnings, "batchId", "createdById", "createdAt", "updatedAt", "readyAt", "pickedUpAt", "pickedUpBy", "cancelReason", "notPickedUpAt", decision, "lateAlertAt", archived)
SELECT s.id || '_' || g, s.code || '-' || g,
       CASE WHEN s.status IN ('SAVED','IN_BATCH','AT_AIRPORT','ARRIVED','READY') THEN 'PICKED_UP'::"ShipmentStatus" ELSE s.status END,
       s."originBranchId", s."destBranchId", s."fromCityId", s."toCityId", s."senderId" || '_' || g, s."receiverId" || '_' || g, s.payer, s.currency, s.subtotal, s.discount, s."discountReason", s.total, true, s.note, s.warnings, NULL, s."createdById",
       s."createdAt" - (g * interval '2 days'), s."updatedAt", s."readyAt" - (g * interval '2 days'), COALESCE(s."pickedUpAt", s."createdAt" + interval '3 days') - (g * interval '2 days'), s."pickedUpBy", s."cancelReason", NULL, s.decision, NULL, g > 20
FROM "Shipment" s CROSS JOIN generate_series(1, :copies) g;

INSERT INTO "Box" (id, "shipmentId", number, "categoryId", description, "declaredValue", "weightKg", price, "photoUrl", "airportOutAt", "airportInAt", "branchInAt")
SELECT b.id || '_' || g, b."shipmentId" || '_' || g, b.number, b."categoryId", b.description, b."declaredValue", b."weightKg", b.price, b."photoUrl", b."airportOutAt", b."airportInAt", b."branchInAt"
FROM "Box" b CROSS JOIN generate_series(1, :copies) g;

INSERT INTO "Payment" (id, "shipmentId", "branchId", "userId", "userName", amount, currency, "paymentTypeId", "proofUrl", at, "dayKey")
SELECT p.id || '_' || g, p."shipmentId" || '_' || g, p."branchId", p."userId", p."userName", p.amount, p.currency, p."paymentTypeId", p."proofUrl", p.at - (g * interval '2 days'), to_char(p.at - (g * interval '2 days'), 'YYYY-MM-DD')
FROM "Payment" p CROSS JOIN generate_series(1, :copies) g;

INSERT INTO "Scan" (id, "shipmentId", "boxNumber", step, "branchId", "userId", "userName", at)
SELECT x.id || '_' || g, x."shipmentId" || '_' || g, x."boxNumber", x.step, x."branchId", x."userId", x."userName", x.at - (g * interval '2 days')
FROM "Scan" x CROSS JOIN generate_series(1, :copies) g;

INSERT INTO "MessageLog" (id, "shipmentId", "branchId", "to", body, kind, status, channel, "providerId", tries, error, cost, "costCurrency", "createdAt", "sentAt", "nextTryAt")
SELECT m.id || '_' || g, m."shipmentId" || '_' || g, m."branchId", m."to", m.body, m.kind, m.status, m.channel, NULL, m.tries, m.error, m.cost, m."costCurrency", m."createdAt" - (g * interval '2 days'), m."sentAt", m."nextTryAt"
FROM "MessageLog" m CROSS JOIN generate_series(1, :copies) g WHERE m."shipmentId" IS NOT NULL;
COMMIT;
ANALYZE;
