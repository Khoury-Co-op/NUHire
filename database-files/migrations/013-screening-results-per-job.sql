-- migrate:up
-- 013: one screening result per resume and job, shared by every group the job
-- is assigned to (OAS-395).
--
-- `Screening_Results` was keyed per group, so each group assigned the same
-- job screened the same resumes again: in the OAS-280 dry run, 80 Gemini
-- calls where 10 would do, and different explanations for identical input. A
-- screen depends only on the resume and the job, so the group comes out of
-- the key, and a group reads the results for the job it is assigned.
--
-- DESTRUCTIVE: it deletes the duplicate rows. For each class, job and resume
-- it keeps one row, preferring a finished screen, then a pending one, then a
-- failed one, and the lowest group_id among equals. The others were the same
-- screen of the same resume against the same job, so nothing a student made
-- is lost, only repeat results. Then it drops `group_id` and makes
-- `(class, job_id, resume_id)` the primary key.
--
-- Safe to run twice: every step runs only while `group_id` is still there.

SET @has_group := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'Screening_Results'
    AND COLUMN_NAME  = 'group_id'
);

-- The new primary key forbids two rows for one class, job and resume, so the
-- duplicates go first.
SET @stmt := IF(
  @has_group > 0,
  'DELETE dup FROM `Screening_Results` dup
   JOIN `Screening_Results` keep
     ON keep.`class` = dup.`class`
    AND keep.`job_id` = dup.`job_id`
    AND keep.`resume_id` = dup.`resume_id`
    AND (
      FIELD(keep.`status`, ''done'', ''pending'', ''failed'')
        < FIELD(dup.`status`, ''done'', ''pending'', ''failed'')
      OR (
        FIELD(keep.`status`, ''done'', ''pending'', ''failed'')
          = FIELD(dup.`status`, ''done'', ''pending'', ''failed'')
        AND keep.`group_id` < dup.`group_id`
      )
    )',
  'SELECT ''Screening_Results is already per job, nothing to delete'' AS note'
);
PREPARE dedupe_stmt FROM @stmt;
EXECUTE dedupe_stmt;
DEALLOCATE PREPARE dedupe_stmt;

SET @stmt := IF(
  @has_group > 0,
  'ALTER TABLE `Screening_Results`
     DROP PRIMARY KEY,
     DROP COLUMN `group_id`,
     ADD PRIMARY KEY (`class`, `job_id`, `resume_id`)',
  'SELECT ''Screening_Results.group_id already dropped, nothing to do'' AS note'
);
PREPARE rekey_stmt FROM @stmt;
EXECUTE rekey_stmt;
DEALLOCATE PREPARE rekey_stmt;

-- migrate:down
