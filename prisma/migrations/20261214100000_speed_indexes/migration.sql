-- CreateIndex
CREATE INDEX "Shipment_senderId_idx" ON "Shipment"("senderId");

-- CreateIndex
CREATE INDEX "Shipment_receiverId_idx" ON "Shipment"("receiverId");

-- CreateIndex
CREATE INDEX "Payment_shipmentId_idx" ON "Payment"("shipmentId");

-- CreateIndex
CREATE INDEX "Payment_dayKey_idx" ON "Payment"("dayKey");

-- CreateIndex
CREATE INDEX "OwnerRequest_shipmentId_idx" ON "OwnerRequest"("shipmentId");


-- Turn off the database "JIT" for this database. JIT is made for very big reports; for our small,
-- quick questions it only added waiting time (the customer list took 266 ms with JIT, 62 ms without).
-- Some hosting companies do not allow this. Then nothing changes and the setup goes on.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET jit = off', current_database());
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Could not turn off JIT: %', SQLERRM;
END $$;
