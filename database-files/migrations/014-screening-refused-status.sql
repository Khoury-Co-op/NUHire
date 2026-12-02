-- migrate:up
-- 014: a `refused` status on `Screening_Results`, for a resume the real-resume
-- guard would not send (OAS-398).
--
-- With SCREENER_ALLOW_REAL_RESUMES off, the screener refuses any resume that
-- is not sample data, and until now marked its row `failed`. Students then
-- saw "Couldn't screen", the same as a real failure. A refusal gets its own
-- status, so the screen can say why it was not screened.
--
-- A failed row for a resume that is not sample data may be either: a
-- refusal, or a real failure while the flag was on. The two cannot be told
-- apart from the row, so those rows are queued again, one run higher. The
-- screener then decides afresh: with the flag off it refuses them, now as
-- `refused`, without calling Gemini; with it on it tries them again.
--
-- NOT destructive: it adds an enum value and requeues rows. Nothing is
-- deleted.
--
-- Safe to run twice: MODIFY COLUMN to the same definition is a no-op, and a
-- second run only requeues rows that have failed again since.

ALTER TABLE `Screening_Results`
  MODIFY COLUMN `status` enum('pending','done','failed','refused') NOT NULL DEFAULT 'pending';

UPDATE `Screening_Results`
SET `status` = 'pending', `run` = `run` + 1
WHERE `status` = 'failed' AND `is_sample` = 0;

-- migrate:down
