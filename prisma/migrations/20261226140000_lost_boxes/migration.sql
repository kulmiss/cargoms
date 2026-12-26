-- A box that never came. A manager marks it as lost, so the other boxes can be picked up.
ALTER TABLE "Box" ADD COLUMN "lostAt" TIMESTAMP(3);
-- The question "what do we pay for the lost box?" waits in the damage reports.
ALTER TABLE "DamageReport" ADD COLUMN "lost" BOOLEAN NOT NULL DEFAULT false;
