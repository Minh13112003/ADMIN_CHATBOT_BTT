-- CreateTable
CREATE TABLE "flight_tickets" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "airline" TEXT NOT NULL,
    "pnr" TEXT NOT NULL,
    "passengers" JSONB NOT NULL,
    "flights" JSONB NOT NULL,
    "baggage" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flight_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flight_tickets_conversationId_createdAt_idx" ON "flight_tickets"("conversationId", "createdAt");

-- AddForeignKey
ALTER TABLE "flight_tickets" ADD CONSTRAINT "flight_tickets_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
