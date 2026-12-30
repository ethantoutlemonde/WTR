/*
  Warnings:

  - Added the required column `encryptedPrivateKey` to the `User` table without a default value. This is not possible if the table is not empty.
  - Added the required column `privateKeyNonce` to the `User` table without a default value. This is not possible if the table is not empty.
  - Added the required column `privateKeySalt` to the `User` table without a default value. This is not possible if the table is not empty.
  - Added the required column `publicKey` to the `User` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "encryptedPrivateKey" TEXT NOT NULL,
ADD COLUMN     "privateKeyNonce" TEXT NOT NULL,
ADD COLUMN     "privateKeySalt" TEXT NOT NULL,
ADD COLUMN     "publicKey" TEXT NOT NULL;
