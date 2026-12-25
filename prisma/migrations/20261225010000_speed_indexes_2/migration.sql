-- Speed: these searches read a whole table each time, and got slower as the data grew.

-- The bell on every open screen asks every 30 seconds what this person did not read yet.
CREATE INDEX "AlertRead_userId_at_alertId_idx" ON "AlertRead"("userId", "at", "alertId");

-- Twilio tells us 2 to 4 times about each message (sent, delivered...). We find the message by its Twilio id.
CREATE INDEX "MessageLog_providerId_idx" ON "MessageLog"("providerId");

-- The messages of one branch, newest first.
CREATE INDEX "MessageLog_branchId_createdAt_idx" ON "MessageLog"("branchId", "createdAt");

-- The Watchdog looks every 15 minutes for money given back.
CREATE INDEX "Payment_at_idx" ON "Payment"("at");

-- Reports, the late check and the daily summary.
CREATE INDEX "Shipment_readyAt_idx" ON "Shipment"("readyAt");
CREATE INDEX "Shipment_pickedUpAt_idx" ON "Shipment"("pickedUpAt");

-- Newest flight batches first.
CREATE INDEX "Batch_createdAt_idx" ON "Batch"("createdAt");
