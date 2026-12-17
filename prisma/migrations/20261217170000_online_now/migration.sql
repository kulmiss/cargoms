-- New permission "users.online": see who is logged in now.
-- The ready-made Owner role gets it (new systems get it from the seed).
UPDATE "Role" SET "permissions" = array_append("permissions", 'users.online')
WHERE "key" = 'owner' AND NOT ('users.online' = ANY("permissions"));
-- The Online now page sorts and filters logins by the last time they were used.
CREATE INDEX IF NOT EXISTS "Session_lastSeenAt_idx" ON "Session" ("lastSeenAt");
