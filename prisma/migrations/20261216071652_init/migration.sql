-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'EXECUTIVE', 'PROGRAM_MANAGER', 'DATA_ENTRY');

-- CreateEnum
CREATE TYPE "SchemeStatus" AS ENUM ('PLANNING', 'ONGOING', 'DELAYED', 'COMPLETED', 'ON_HOLD');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'DELAYED');

-- CreateEnum
CREATE TYPE "PriorityLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'BLOCKED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ApprovalType" AS ENUM ('PC1', 'REVISED_PC1', 'ADMINISTRATIVE_APPROVAL', 'TECHNICAL_SANCTION', 'PDWP', 'DDWP', 'CDWP', 'NOC', 'OTHER');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING_SUBMISSION', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'RETURNED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ProcurementType" AS ENUM ('GOODS', 'WORKS', 'CONSULTANCY', 'SERVICES');

-- CreateEnum
CREATE TYPE "ProcurementMethod" AS ENUM ('PPRA_OPEN', 'EPADS', 'LIMITED_TENDER', 'DIRECT_CONTRACT', 'OTHER');

-- CreateEnum
CREATE TYPE "ProcurementStatus" AS ENUM ('PLANNED', 'TENDER_FLOATED', 'BID_EVALUATION', 'AWARDED', 'IN_DELIVERY', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('PC1', 'SANCTION_ORDER', 'FINANCIAL_REPORT', 'PROGRESS_REPORT', 'TENDER_DOCUMENT', 'CONTRACT_AWARD', 'SITE_PHOTO', 'MEETING_MINUTES', 'OTHER');

-- CreateEnum
CREATE TYPE "ExtractionStatus" AS ENUM ('NONE', 'PENDING', 'REVIEW_NEEDED', 'APPLIED', 'FAILED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'DATA_ENTRY',
    "wing" TEXT,
    "designation" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Scheme" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "wing" TEXT,
    "district" TEXT,
    "focalPerson" TEXT,
    "focalContact" TEXT,
    "approvedCost" DECIMAL(18,2) NOT NULL,
    "startDate" TIMESTAMP(3),
    "targetEndDate" TIMESTAMP(3),
    "status" "SchemeStatus" NOT NULL DEFAULT 'PLANNING',
    "description" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Scheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialEntry" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "fiscalYear" TEXT NOT NULL,
    "periodLabel" TEXT NOT NULL,
    "allocationAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "releasedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "expenditureAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "liabilityAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "entryDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhysicalMilestone" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "weightPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "targetPct" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "achievedPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "dueDate" TIMESTAMP(3),
    "completedDate" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhysicalMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingActivity" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignedTo" TEXT,
    "wing" TEXT,
    "priority" "PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
    "dueDate" TIMESTAMP(3),
    "status" "ActivityStatus" NOT NULL DEFAULT 'OPEN',
    "blockerReason" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PendingActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalRecord" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "approvalType" "ApprovalType" NOT NULL,
    "title" TEXT NOT NULL,
    "forumName" TEXT,
    "referenceNo" TEXT,
    "submittedDate" TIMESTAMP(3),
    "approvedDate" TIMESTAMP(3),
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING_SUBMISSION',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApprovalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcurementItem" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "packageName" TEXT NOT NULL,
    "procurementType" "ProcurementType" NOT NULL,
    "method" "ProcurementMethod" NOT NULL DEFAULT 'EPADS',
    "estimatedCost" DECIMAL(18,2),
    "contractAmount" DECIMAL(18,2),
    "vendorName" TEXT,
    "tenderDate" TIMESTAMP(3),
    "contractDate" TIMESTAMP(3),
    "status" "ProcurementStatus" NOT NULL DEFAULT 'PLANNED',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcurementItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "approvalId" TEXT,
    "procurementId" TEXT,
    "title" TEXT NOT NULL,
    "docType" "DocumentType" NOT NULL DEFAULT 'OTHER',
    "fiscalYear" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "notes" TEXT,
    "extractionStatus" "ExtractionStatus" NOT NULL DEFAULT 'NONE',
    "extractedPayload" JSONB,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "summary" TEXT,
    "changes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_isActive_idx" ON "User"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Scheme_code_key" ON "Scheme"("code");

-- CreateIndex
CREATE INDEX "Scheme_status_idx" ON "Scheme"("status");

-- CreateIndex
CREATE INDEX "Scheme_category_idx" ON "Scheme"("category");

-- CreateIndex
CREATE INDEX "Scheme_isArchived_idx" ON "Scheme"("isArchived");

-- CreateIndex
CREATE INDEX "FinancialEntry_schemeId_idx" ON "FinancialEntry"("schemeId");

-- CreateIndex
CREATE INDEX "FinancialEntry_fiscalYear_idx" ON "FinancialEntry"("fiscalYear");

-- CreateIndex
CREATE INDEX "PhysicalMilestone_schemeId_idx" ON "PhysicalMilestone"("schemeId");

-- CreateIndex
CREATE INDEX "PhysicalMilestone_status_idx" ON "PhysicalMilestone"("status");

-- CreateIndex
CREATE INDEX "PendingActivity_schemeId_idx" ON "PendingActivity"("schemeId");

-- CreateIndex
CREATE INDEX "PendingActivity_status_idx" ON "PendingActivity"("status");

-- CreateIndex
CREATE INDEX "PendingActivity_priority_idx" ON "PendingActivity"("priority");

-- CreateIndex
CREATE INDEX "PendingActivity_dueDate_idx" ON "PendingActivity"("dueDate");

-- CreateIndex
CREATE INDEX "ApprovalRecord_schemeId_idx" ON "ApprovalRecord"("schemeId");

-- CreateIndex
CREATE INDEX "ApprovalRecord_status_idx" ON "ApprovalRecord"("status");

-- CreateIndex
CREATE INDEX "ApprovalRecord_approvalType_idx" ON "ApprovalRecord"("approvalType");

-- CreateIndex
CREATE INDEX "ProcurementItem_schemeId_idx" ON "ProcurementItem"("schemeId");

-- CreateIndex
CREATE INDEX "ProcurementItem_status_idx" ON "ProcurementItem"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Document_storageKey_key" ON "Document"("storageKey");

-- CreateIndex
CREATE INDEX "Document_schemeId_idx" ON "Document"("schemeId");

-- CreateIndex
CREATE INDEX "Document_docType_idx" ON "Document"("docType");

-- CreateIndex
CREATE INDEX "Document_extractionStatus_idx" ON "Document"("extractionStatus");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalMilestone" ADD CONSTRAINT "PhysicalMilestone_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingActivity" ADD CONSTRAINT "PendingActivity_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalRecord" ADD CONSTRAINT "ApprovalRecord_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcurementItem" ADD CONSTRAINT "ProcurementItem_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "ApprovalRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "ProcurementItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
