-- AlterEnum
ALTER TYPE "Publisher" ADD VALUE IF NOT EXISTS 'Frontrier';

-- DropForeignKey
ALTER TABLE "academicPublications" DROP CONSTRAINT IF EXISTS "academicPublications_subCategoryId_fkey";

-- AlterTable
ALTER TABLE "academicPublications"
  ALTER COLUMN "subCategoryId" DROP NOT NULL,
  ALTER COLUMN "publisher" DROP NOT NULL,
  ALTER COLUMN "publicationType" DROP NOT NULL,
  ALTER COLUMN "URL" SET NOT NULL,
  ALTER COLUMN "openAccessType" DROP NOT NULL,
  ALTER COLUMN "workflow" DROP NOT NULL;

-- AlterTable
ALTER TABLE "publicationYearlyMetrics"
  ALTER COLUMN "totalCitations" DROP NOT NULL,
  ALTER COLUMN "articleDownloads" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "publicationSubcategories_domainId_name_key" ON "publicationSubcategories"("domainId", "name");

-- AddForeignKey
ALTER TABLE "academicPublications"
  ADD CONSTRAINT "academicPublications_subCategoryId_fkey"
  FOREIGN KEY ("subCategoryId") REFERENCES "publicationSubcategories"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
