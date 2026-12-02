-- AlterTable
ALTER TABLE "hackathon" ADD COLUMN     "maxParticipants" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "minParticipants" INTEGER NOT NULL DEFAULT 40;
