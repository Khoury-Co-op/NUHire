-- migrate:up
-- 012: `Class_Sessions`, one row per run of the activity in a class, so a class
-- can run it more than once and keep each run as a past session.
--
-- `status` is `live` from start until the professor ends it. A class can have at
-- most one live session; any number of ended ones. `mode` is stored here and
-- means nothing yet: instructor or self pacing is enforced by a later ticket.
--
-- NOT destructive: it only adds a table. No existing row is modified or deleted.
-- Existing group data is not tied to a session by this migration; that comes
-- with the migration that adds `session_id` to the group-work tables.
--
-- Safe to run twice: CREATE TABLE IF NOT EXISTS is a no-op the second time.

CREATE TABLE IF NOT EXISTS `Class_Sessions` (
  `id` int NOT NULL AUTO_INCREMENT,
  -- The CRN. Deleting the class takes its sessions with it, like its postings
  -- and resumes.
  `class_id` int NOT NULL,
  `status` enum('live','ended') NOT NULL DEFAULT 'live',
  -- Self pacing is how the app already works, so it is the default.
  `mode` enum('instructor','self') NOT NULL DEFAULT 'self',
  `started_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ended_at` timestamp NULL DEFAULT NULL,
  -- The class id while the session is live and NULL once it has ended. MySQL
  -- lets a unique key hold any number of NULLs, so the key below allows many
  -- ended sessions per class and refuses a second live one, even for two
  -- requests at the same instant. VIRTUAL, not STORED: MySQL rejects a
  -- cascading foreign key on a column a STORED generated column is built from.
  `live_class_id` int GENERATED ALWAYS AS (IF(`status` = 'live', `class_id`, NULL)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `one_live_session_per_class` (`live_class_id`),
  -- Listing a class's sessions, newest first.
  KEY `class_sessions_class_idx` (`class_id`, `started_at`),
  CONSTRAINT `class_sessions_class_fk` FOREIGN KEY (`class_id`) REFERENCES `Moderator` (`crn`) ON DELETE CASCADE,
  -- Ended means it has an end time, and a live session has none.
  CONSTRAINT `class_sessions_ended_has_end_time` CHECK ((`status` = 'ended') = (`ended_at` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- migrate:down
