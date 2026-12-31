-- CreateEnum
CREATE TYPE "MailKind" AS ENUM ('INVITE', 'WELCOME', 'VERIFY', 'RESEND', 'RESET', 'CHANGED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EmailJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "MailKind" NOT NULL,
    "addressHash" TEXT NOT NULL,
    "tokenHash" TEXT,
    "expiresAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextAttempt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "providerId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "failure" TEXT,

    CONSTRAINT "EmailJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailEvent" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailLimit" (
    "key" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "EmailLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailJob_tokenHash_key" ON "EmailJob"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "EmailJob_providerId_key" ON "EmailJob"("providerId");

-- CreateIndex
CREATE INDEX "EmailJob_userId_kind_createdAt_idx" ON "EmailJob"("userId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "EmailJob_nextAttempt_idx" ON "EmailJob"("nextAttempt");

-- CreateIndex
CREATE INDEX "EmailJob_expiresAt_idx" ON "EmailJob"("expiresAt");

-- CreateIndex
CREATE INDEX "EmailJob_createdAt_idx" ON "EmailJob"("createdAt");

-- CreateIndex
CREATE INDEX "EmailEvent_providerId_occurredAt_idx" ON "EmailEvent"("providerId", "occurredAt");

-- CreateIndex
CREATE INDEX "EmailEvent_receivedAt_idx" ON "EmailEvent"("receivedAt");

-- CreateIndex
CREATE INDEX "EmailLimit_startsAt_idx" ON "EmailLimit"("startsAt");

-- AddForeignKey
ALTER TABLE "EmailJob" ADD CONSTRAINT "EmailJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing accounts have already been authorized by the operator.
UPDATE "User" SET "emailVerifiedAt" = "updatedAt" WHERE "localLoginEnabled";
ALTER TABLE "EmailJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmailEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmailLimit" ENABLE ROW LEVEL SECURITY;
