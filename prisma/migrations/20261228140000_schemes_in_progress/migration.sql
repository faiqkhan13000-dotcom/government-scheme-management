-- ONGOING is the existing scheme status for "In progress".
ALTER TABLE "Scheme" ALTER COLUMN "status" SET DEFAULT 'ONGOING';
UPDATE "Scheme" SET "status" = 'ONGOING', "updatedAt" = CURRENT_TIMESTAMP
WHERE "status" <> 'ONGOING' AND NOT "isArchived";
