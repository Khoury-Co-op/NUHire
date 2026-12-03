-- migrate:up
-- 013: `Class_Sessions.results_released_at`, when the professor let students
-- see that session's results. NULL means the results are still hidden.
--
-- NOT destructive: it adds one nullable column. No row is modified or deleted,
-- so every existing session starts with its results hidden.
--
-- Safe to run twice: ADD COLUMN has no IF NOT EXISTS in MySQL, so the column
-- is checked first.

SET @column_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'Class_Sessions'
    AND COLUMN_NAME  = 'results_released_at'
);

SET @stmt := IF(
  @column_exists = 0,
  'ALTER TABLE `Class_Sessions` ADD COLUMN `results_released_at` timestamp NULL DEFAULT NULL AFTER `ended_at`',
  'SELECT ''Class_Sessions.results_released_at already present, nothing to do'' AS note'
);

PREPARE alter_stmt FROM @stmt;
EXECUTE alter_stmt;
DEALLOCATE PREPARE alter_stmt;

-- migrate:down
