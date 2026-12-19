-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'RESPONSE_REJECTED';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "toolsKeys" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Ключи для уже существующих заказов (правила те же, что в utils/toolKey.js)
UPDATE "orders" SET "toolsKeys" = ARRAY(
	SELECT CASE WHEN length(k) > 4 AND k LIKE '%js' THEN left(k, length(k) - 2) ELSE k END
	FROM (
		SELECT lower(regexp_replace(t, '[[:space:]._/\\-]+', '', 'g')) AS k
		FROM unnest("tools") AS t
	) AS keys
);
UPDATE "orders" SET "toolsSearch" = array_to_string("toolsKeys", ' ');
