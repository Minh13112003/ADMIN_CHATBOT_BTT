-- AlterTable
ALTER TABLE "flight_tickets" ADD COLUMN     "dealId" TEXT;

-- CreateIndex
CREATE INDEX "flight_tickets_dealId_idx" ON "flight_tickets"("dealId");

-- AddForeignKey
ALTER TABLE "flight_tickets" ADD CONSTRAINT "flight_tickets_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
