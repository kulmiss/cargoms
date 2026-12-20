-- Wrong tries on the public tracking page, kept in the database (they were lost when the app restarted).
CREATE TABLE "GuessCount" (
    "key" TEXT NOT NULL,
    "n" INTEGER NOT NULL DEFAULT 0,
    "first" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuessCount_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "GuessCount_first_idx" ON "GuessCount"("first");

-- The payments in a confirmed money check, so a payment saved at the same moment as the confirm is never lost.
ALTER TABLE "MoneyCheck" ADD COLUMN "paymentIds" JSONB;

-- When the last send try of a message started. Only a try that started long ago counts as "stuck".
ALTER TABLE "MessageLog" ADD COLUMN "sendingAt" TIMESTAMP(3);
