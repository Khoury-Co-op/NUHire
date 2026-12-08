-- migrate:up
-- 020: `InterviewPage.verdict` and `InterviewPage.heard`, the interview
-- screen's Strong / Mixed / Weak call and the job qualifications the student
-- heard in the interview (OAS-362).
--
-- They live on the existing row, one per student per candidate, so a save is
-- one upsert on `unique_student_candidate`, and a job reassignment that clears
-- a group's interview ratings clears these with them. The API still writes
-- question1 to question4 from the verdict, so the offer page, the debrief and
-- present mode keep reading the numbers they read today.
--
-- verdict is NULL on rows saved before this, which carry only the numbers.
-- heard is a JSON array of strings; NULL on those same rows.
--
-- NOT destructive: it adds two nullable columns. No row is modified or deleted.
--
-- Safe to run twice: ADD COLUMN has no IF NOT EXISTS in MySQL, so each column
-- is checked first.

SET @column_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'InterviewPage'
    AND COLUMN_NAME  = 'verdict'
);

SET @stmt := IF(
  @column_exists = 0,
  'ALTER TABLE `InterviewPage` ADD COLUMN `verdict` enum(''strong'',''mixed'',''weak'') NULL DEFAULT NULL AFTER `checked`',
  'SELECT ''InterviewPage.verdict already present, nothing to do'' AS note'
);

PREPARE alter_stmt FROM @stmt;
EXECUTE alter_stmt;
DEALLOCATE PREPARE alter_stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'InterviewPage'
    AND COLUMN_NAME  = 'heard'
);

SET @stmt := IF(
  @column_exists = 0,
  'ALTER TABLE `InterviewPage` ADD COLUMN `heard` json NULL AFTER `verdict`',
  'SELECT ''InterviewPage.heard already present, nothing to do'' AS note'
);

PREPARE alter_stmt FROM @stmt;
EXECUTE alter_stmt;
DEALLOCATE PREPARE alter_stmt;

-- migrate:down
