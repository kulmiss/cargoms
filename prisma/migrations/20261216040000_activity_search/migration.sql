-- Speed: the Activity Log search box looks inside the summary and the worker name.
-- Without these indexes, a search with no match read every row (about 0.3 s with 300,000 rows).
CREATE INDEX IF NOT EXISTS "ActivityLog_summary_trgm" ON "ActivityLog" USING gin (summary gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "ActivityLog_userName_trgm" ON "ActivityLog" USING gin ("userName" gin_trgm_ops);
-- Speed: the Messages search looks inside the phone number.
CREATE INDEX IF NOT EXISTS "MessageLog_to_trgm" ON "MessageLog" USING gin ("to" gin_trgm_ops);
