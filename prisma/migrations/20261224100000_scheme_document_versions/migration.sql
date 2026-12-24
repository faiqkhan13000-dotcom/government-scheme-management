BEGIN;

ALTER TYPE "DocumentType" ADD VALUE 'RFB' AFTER 'PC1';

ALTER TABLE "Document" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE TABLE "DocumentVersion" (
    "documentId" TEXT NOT NULL,
    "number" INTEGER NOT NULL CHECK ("number" >= 2),
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("documentId", "number"),
    CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DocumentVersion_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DocumentVersion_storageKey_key" ON "DocumentVersion"("storageKey");
CREATE INDEX "Document_schemeId_deletedAt_createdAt_idx" ON "Document"("schemeId", "deletedAt", "createdAt");

COMMIT;
