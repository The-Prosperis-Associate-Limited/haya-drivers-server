-- CreateTable
CREATE TABLE "DriverSearchAlert" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "driver_type" "DriverType",
    "state" TEXT,
    "city" TEXT,
    "budget_max" INTEGER,
    "last_checked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverSearchAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DriverSearchAlert_clientId_idx" ON "DriverSearchAlert"("clientId");

-- AddForeignKey
ALTER TABLE "DriverSearchAlert" ADD CONSTRAINT "DriverSearchAlert_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "HireRequest" ADD COLUMN "staffingRequestId" TEXT;

-- CreateIndex
CREATE INDEX "HireRequest_staffingRequestId_idx" ON "HireRequest"("staffingRequestId");

-- AddForeignKey
ALTER TABLE "HireRequest" ADD CONSTRAINT "HireRequest_staffingRequestId_fkey" FOREIGN KEY ("staffingRequestId") REFERENCES "StaffingRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
