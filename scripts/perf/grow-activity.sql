-- Adds 300,000 Activity Log rows to the TEST database, to check that the Activity Log stays fast.
-- Run only on a test database, after grow-data.sql:  psql "$PERF_DATABASE_URL" -f scripts/perf/grow-activity.sql
\set ON_ERROR_STOP on
INSERT INTO "ActivityLog" (at, "userId", "userName", "branchId", action, entity, "entityId", summary)
SELECT now() - (g * interval '1 minute'), u.id, u.name, u."branchId", (ARRAY['shipment.create','scan.branch_in','payment.take','pickup.done','batch.items'])[1 + g % 5], 'shipment', s.id, 'Saved ' || s.code || ': test activity row'
FROM generate_series(1, 300000) g
JOIN LATERAL (SELECT id, name, "branchId" FROM "User" ORDER BY id OFFSET (g % 15) LIMIT 1) u ON true
JOIN LATERAL (SELECT id, code FROM "Shipment" ORDER BY id OFFSET (g % 1000) LIMIT 1) s ON true;
ANALYZE;
