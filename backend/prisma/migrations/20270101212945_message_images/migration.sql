-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "imageCiphertext" BYTEA,
ADD COLUMN     "imageNonce" TEXT;
