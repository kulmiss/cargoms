-- An item with nothing to pay (a 100% discount) and "Receiver pays" was saved as "not paid", so it stayed in the
-- list of unpaid items for ever. New items are right now; this puts the old ones right.
UPDATE "Shipment" SET "paid" = true WHERE "total" = 0 AND "paid" = false;
