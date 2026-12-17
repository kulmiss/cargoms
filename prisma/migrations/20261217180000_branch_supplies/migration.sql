-- CreateTable
CREATE TABLE "SupplyItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "lowAt" INTEGER NOT NULL DEFAULT 10,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplyItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplyStock" (
    "itemId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplyStock_pkey" PRIMARY KEY ("itemId","branchId")
);

-- CreateTable
CREATE TABLE "SupplyMove" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "countAfter" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "shipmentId" TEXT,
    "sendId" TEXT,
    "userId" TEXT,
    "userName" TEXT NOT NULL DEFAULT '',
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplyMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplySend" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ON_THE_WAY',
    "lines" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT NOT NULL DEFAULT '',
    "askId" TEXT,
    "sentById" TEXT NOT NULL,
    "sentByName" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gotById" TEXT,
    "gotByName" TEXT,
    "gotAt" TIMESTAMP(3),
    "gotNote" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "SupplySend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplyAsk" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "lines" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT NOT NULL DEFAULT '',
    "askedById" TEXT NOT NULL,
    "askedByName" TEXT NOT NULL,
    "answeredBy" TEXT,
    "answerNote" TEXT NOT NULL DEFAULT '',
    "sendId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),

    CONSTRAINT "SupplyAsk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupplyItem_name_key" ON "SupplyItem"("name");

-- CreateIndex
CREATE INDEX "SupplyStock_branchId_idx" ON "SupplyStock"("branchId");

-- CreateIndex
CREATE INDEX "SupplyMove_branchId_at_idx" ON "SupplyMove"("branchId", "at");

-- CreateIndex
CREATE INDEX "SupplyMove_itemId_at_idx" ON "SupplyMove"("itemId", "at");

-- CreateIndex
CREATE INDEX "SupplyMove_shipmentId_idx" ON "SupplyMove"("shipmentId");

-- CreateIndex
CREATE INDEX "SupplySend_branchId_status_idx" ON "SupplySend"("branchId", "status");

-- CreateIndex
CREATE INDEX "SupplySend_status_sentAt_idx" ON "SupplySend"("status", "sentAt");

-- CreateIndex
CREATE INDEX "SupplyAsk_branchId_status_idx" ON "SupplyAsk"("branchId", "status");

-- CreateIndex
CREATE INDEX "SupplyAsk_status_createdAt_idx" ON "SupplyAsk"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "SupplyStock" ADD CONSTRAINT "SupplyStock_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SupplyItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplyMove" ADD CONSTRAINT "SupplyMove_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SupplyItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Give the new supply rights to the ready-made roles that already exist (the seed does not change them).
UPDATE "Role" SET "permissions" = array(SELECT DISTINCT unnest("permissions" || ARRAY['supplies.view','supplies.receive','supplies.ask','supplies.change','supplies.alerts','supplies.send','supplies.items']))
  WHERE "key" IN ('owner', 'super_admin');
UPDATE "Role" SET "permissions" = array(SELECT DISTINCT unnest("permissions" || ARRAY['supplies.view','supplies.receive','supplies.ask','supplies.change','supplies.alerts']))
  WHERE "key" = 'branch_manager';
