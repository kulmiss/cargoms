-- A form sends the same key when "Save" is pressed again. The internet can stop just after a save: before, the
-- second press saved the same shipment or flight batch two times. Rows older than 2 days are removed by the health job.
CREATE TABLE "SavedForm" (
    "key" TEXT NOT NULL,
    "bodyHash" TEXT NOT NULL,
    "answer" JSONB,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedForm_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "SavedForm_at_idx" ON "SavedForm"("at");

-- The driver can be anyone: "his city" is now "one city" (only when nobody changed the text).
UPDATE "Role" SET "description" = 'Takes flight batches to the airport and brings them back. Works for all branches in one city.' WHERE "description" = 'Takes flight batches to the airport and brings them back. Works for all branches in his city.';
