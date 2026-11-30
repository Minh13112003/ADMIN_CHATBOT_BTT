-- CreateTable
CREATE TABLE "broadcast_templates" (
    "id" TEXT NOT NULL,
    "createdById" TEXT,
    "createdByName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "imagePath" TEXT,
    "imageType" TEXT,
    "imageName" TEXT,
    "imageSize" INTEGER,
    "useCount" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "broadcast_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "broadcast_templates_updatedAt_idx" ON "broadcast_templates"("updatedAt");

-- AddForeignKey
ALTER TABLE "broadcast_templates" ADD CONSTRAINT "broadcast_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

