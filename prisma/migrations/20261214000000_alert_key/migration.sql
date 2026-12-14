ALTER TABLE "Alert" ADD COLUMN "key" TEXT;
CREATE INDEX "Alert_key_idx" ON "Alert"("key");
