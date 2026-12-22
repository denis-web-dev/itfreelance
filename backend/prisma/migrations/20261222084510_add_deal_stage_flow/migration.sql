-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'STAGE_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'STAGE_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE 'STAGE_REVISION';
ALTER TYPE "NotificationType" ADD VALUE 'DEAL_COMPLETED';
ALTER TYPE "NotificationType" ADD VALUE 'DEAL_CANCELLED';

-- AlterTable
ALTER TABLE "deal_stages" ADD COLUMN     "feeAmount" INTEGER NOT NULL DEFAULT 0;
