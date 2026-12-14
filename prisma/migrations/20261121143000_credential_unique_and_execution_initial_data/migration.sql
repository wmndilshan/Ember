-- Deduplicate credentials that would violate (userId, type, name) uniqueness.
-- Keep the most recently updated row; rename older duplicates.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY "userId", type, name
      ORDER BY "updatedAt" DESC, id DESC
    ) AS rn
  FROM "Credential"
)
UPDATE "Credential" AS c
SET name = c.name || '_dup_' || LEFT(c.id, 8)
FROM ranked AS r
WHERE c.id = r.id AND r.rn > 1;

-- CreateIndex
CREATE UNIQUE INDEX "Credential_userId_type_name_key" ON "Credential"("userId", "type", "name");

-- AlterTable
ALTER TABLE "Execution" ADD COLUMN "initialData" JSONB;
