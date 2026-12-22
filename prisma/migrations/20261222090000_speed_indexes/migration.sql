-- Speed: the outside alerts check (every 2 minutes) counts the messages sent in the last 30 minutes.
-- Without this index the database read every sent message (about 30 ms with 370,000 messages, more later).
CREATE INDEX "MessageLog_status_sentAt_idx" ON "MessageLog"("status", "sentAt");
