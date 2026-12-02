-- migrate:up
-- 015: `Screening_Results.listed_keywords`, the keywords a resume only lists
-- (OAS-396).
--
-- A resume that names every keyword in its skills section and shows none of
-- them in its experience scored 100, the same as one that shows them all. The
-- score now counts a keyword only listed in a skills list or summary as half,
-- and the screen shows those keywords on their own, so the column holds them
-- apart from the ones shown (`matched_keywords`) and the ones missing.
--
-- A finished result from before this keeps its old score, which counted every
-- listed keyword in full, so every done row is queued again, one run higher,
-- and scored the new way. Pending and failed rows run anyway.
--
-- NOT destructive: it adds a nullable column and requeues finished screens.
-- Nothing is deleted.
--
-- Safe to run twice: ADD COLUMN has no IF NOT EXISTS in MySQL, so the column
-- is checked first, and only a run that added it requeues.

SET @column_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'Screening_Results'
    AND COLUMN_NAME  = 'listed_keywords'
);

SET @stmt := IF(
  @column_exists = 0,
  'ALTER TABLE `Screening_Results` ADD COLUMN `listed_keywords` json NULL AFTER `matched_keywords`',
  'SELECT ''Screening_Results.listed_keywords already present, nothing to do'' AS note'
);
PREPARE alter_stmt FROM @stmt;
EXECUTE alter_stmt;
DEALLOCATE PREPARE alter_stmt;

SET @stmt := IF(
  @column_exists = 0,
  'UPDATE `Screening_Results`
   SET `status` = ''pending'', `score` = NULL, `matched_keywords` = NULL,
       `missed_keywords` = NULL, `ai_summary` = NULL, `run` = `run` + 1
   WHERE `status` = ''done''',
  'SELECT ''finished screens were already requeued, nothing to do'' AS note'
);
PREPARE requeue_stmt FROM @stmt;
EXECUTE requeue_stmt;
DEALLOCATE PREPARE requeue_stmt;

-- migrate:down
