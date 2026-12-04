-- MySQL dump 10.13  Distrib 8.0.42, for macos15 (x86_64)
--
-- Host: localhost    Database: pandployer
-- ------------------------------------------------------
-- Server version	9.4.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `Candidates`
--

DROP TABLE IF EXISTS `Candidates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Candidates` (
  `id` int NOT NULL AUTO_INCREMENT,
  `resume_id` int NOT NULL,
  `interview` varchar(255) NOT NULL,
  `f_name` varchar(45) NOT NULL,
  `l_name` varchar(45) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `resume_id_UNIQUE` (`resume_id`),
  KEY `resume_id` (`resume_id`),
  CONSTRAINT `fk_candidates_resume` FOREIGN KEY (`resume_id`) REFERENCES `Resume_pdfs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `GroupConfirmations`
--
-- Server-side record of who has confirmed the group's resume selection in
-- res-review-group. It used to live only in React state, so a refresh reset it
-- to nothing and a student who had already confirmed could not confirm again.
-- Added by migrations/004-group-confirmations.sql; keep the two in step.
--

DROP TABLE IF EXISTS `GroupConfirmations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `GroupConfirmations` (
  `group_id` int NOT NULL,
  `class` int NOT NULL,
  `student_id` int NOT NULL,
  `confirmed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`group_id`, `class`, `student_id`),
  KEY `student_id` (`student_id`),
  CONSTRAINT `GroupConfirmations_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Step_Completion`
--
-- Durable per-student step completion, so the group barrier survives an API
-- restart. It used to live in `global.completedResReview`, a plain object in
-- the process; a restart, a reconnect, or a student offline at the instant of
-- release each stranded the whole group permanently. Added by
-- migrations/005-step-completion.sql; keep the two in step.
--

DROP TABLE IF EXISTS `Step_Completion`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Step_Completion` (
  `student_id` int NOT NULL,
  `class` int NOT NULL,
  `group_id` int NOT NULL,
  `step` enum('none','job_description','res_1','res_2','interview','offer','employer') NOT NULL,
  `completed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`student_id`, `class`, `group_id`, `step`),
  KEY `barrier_lookup` (`class`, `group_id`, `step`),
  CONSTRAINT `Step_Completion_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Screening_Results`
--
-- The screener's result for each resume against each posting, shared by every
-- group assigned that posting. Added by migrations/010-screening-results.sql
-- and keyed per job by 016-screening-results-per-job.sql. `refused` is from
-- 017-screening-refused-status.sql and `listed_keywords` from
-- 018-screening-listed-keywords.sql. Keep them in step.
--

DROP TABLE IF EXISTS `Screening_Results`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Screening_Results` (
  `class` int NOT NULL,
  `job_id` int NOT NULL,
  `resume_id` int NOT NULL,
  `status` enum('pending','done','failed','refused') NOT NULL DEFAULT 'pending',
  `score` tinyint unsigned DEFAULT NULL,
  `matched_keywords` json DEFAULT NULL,
  `listed_keywords` json DEFAULT NULL,
  `missed_keywords` json DEFAULT NULL,
  `ai_summary` text,
  `is_sample` tinyint(1) NOT NULL DEFAULT '0',
  `run` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`class`, `job_id`, `resume_id`),
  KEY `screening_results_job_idx` (`job_id`),
  KEY `screening_results_resume_idx` (`resume_id`),
  CONSTRAINT `screening_results_job_fk` FOREIGN KEY (`job_id`) REFERENCES `job_descriptions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `screening_results_resume_fk` FOREIGN KEY (`resume_id`) REFERENCES `Resume_pdfs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Class_Sessions`
--
-- One row per run of the activity in a class. A class has at most one live
-- session and any number of ended ones: `live_class_id` is the class id while
-- live and NULL after, and its unique key allows many NULLs. VIRTUAL because
-- MySQL rejects a cascading foreign key on a column a STORED generated column
-- is built from. `results_released_at` is when the professor let students see
-- the session's results. Added by migrations/012-class-sessions.sql and
-- 013-session-results-released.sql; keep them in step.
--

DROP TABLE IF EXISTS `Class_Sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Class_Sessions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `class_id` int NOT NULL,
  `status` enum('live','ended') NOT NULL DEFAULT 'live',
  `mode` enum('instructor','self') NOT NULL DEFAULT 'self',
  `started_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ended_at` timestamp NULL DEFAULT NULL,
  `results_released_at` timestamp NULL DEFAULT NULL,
  `live_class_id` int GENERATED ALWAYS AS (IF(`status` = 'live', `class_id`, NULL)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `one_live_session_per_class` (`live_class_id`),
  KEY `class_sessions_class_idx` (`class_id`, `started_at`),
  CONSTRAINT `class_sessions_class_fk` FOREIGN KEY (`class_id`) REFERENCES `Moderator` (`crn`) ON DELETE CASCADE,
  CONSTRAINT `class_sessions_ended_has_end_time` CHECK ((`status` = 'ended') = (`ended_at` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Group_Vote_Round` and `Group_Vote_Ballot`
--
-- Group votes decided by majority of present students, with one revote and a
-- professor tiebreak. The rounds and the revote deadline live here, not in the
-- API process, so a vote in progress survives a restart. Added by
-- migrations/015-group-votes.sql; keep the two in step.
--

DROP TABLE IF EXISTS `Group_Vote_Ballot`;
DROP TABLE IF EXISTS `Group_Vote_Round`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Group_Vote_Round` (
  `id` int NOT NULL AUTO_INCREMENT,
  `class` int NOT NULL,
  `group_id` int NOT NULL,
  `kind` enum('resume_review','final_pick') NOT NULL,
  `attempt` tinyint NOT NULL DEFAULT 1,
  `round` tinyint NOT NULL,
  `options` json NOT NULL,
  `status` enum('open','tied','escalated','decided') NOT NULL DEFAULT 'open',
  `winners` json DEFAULT NULL,
  `tied` json DEFAULT NULL,
  `decided_by` enum('majority','professor') DEFAULT NULL,
  `opened_at` timestamp NOT NULL,
  `deadline_at` timestamp NULL DEFAULT NULL,
  `closed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_group_vote_round` (`class`, `group_id`, `kind`, `attempt`, `round`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Group_Vote_Ballot` (
  `round_id` int NOT NULL,
  `student_id` int NOT NULL,
  `resume_id` int NOT NULL,
  `vote` enum('yes','no') NOT NULL,
  `voted_at` timestamp NOT NULL,
  PRIMARY KEY (`round_id`, `student_id`, `resume_id`),
  KEY `student_id` (`student_id`),
  CONSTRAINT `Group_Vote_Ballot_round_fk` FOREIGN KEY (`round_id`) REFERENCES `Group_Vote_Round` (`id`) ON DELETE CASCADE,
  CONSTRAINT `Group_Vote_Ballot_user_fk` FOREIGN KEY (`student_id`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `GroupsInfo`
--

DROP TABLE IF EXISTS `GroupsInfo`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `GroupsInfo` (
  `id` int NOT NULL AUTO_INCREMENT,
  `class_id` int NOT NULL,
  `started` tinyint NOT NULL DEFAULT '0',
  `group_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_class_group` (`class_id`,`id`),
  CONSTRAINT `groupsinfo_ibfk_1` FOREIGN KEY (`class_id`) REFERENCES `Moderator` (`crn`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Interview_Status`
--

DROP TABLE IF EXISTS `Interview_Status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Interview_Status` (
  `student_id` int NOT NULL,
  `finished` tinyint NOT NULL DEFAULT '0',
  `group_id` varchar(45) NOT NULL,
  `class` int NOT NULL,
  PRIMARY KEY (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Interview_vids`
--

DROP TABLE IF EXISTS `Interview_vids`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Interview_vids` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `resume_id` int NOT NULL,
  `video_path` varchar(255) NOT NULL,
  `uploaded_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_interview_vids_resume` (`resume_id`),
  CONSTRAINT `fk_interview_vids_resume` FOREIGN KEY (`resume_id`) REFERENCES `Resume_pdfs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `InterviewPage`
--

DROP TABLE IF EXISTS `InterviewPage`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `InterviewPage` (
  `id` int NOT NULL AUTO_INCREMENT,
  `student_id` int NOT NULL,
  `group_id` int NOT NULL,
  `class` int NOT NULL,
  `question1` int NOT NULL,
  `question2` int NOT NULL,
  `question3` int NOT NULL,
  `question4` int NOT NULL,
  `candidate_id` int NOT NULL,
  `checked` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_student_candidate` (`student_id`,`candidate_id`),
  KEY `student_id` (`student_id`),
  KEY `candidate_id` (`candidate_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `InterviewPopup`
--

DROP TABLE IF EXISTS `InterviewPopup`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `InterviewPopup` (
  `candidate_id` int NOT NULL,
  `group_id` int NOT NULL,
  `class` int NOT NULL,
  `question1` int NOT NULL,
  `question2` int NOT NULL,
  `question3` int NOT NULL,
  `question4` int NOT NULL,
  PRIMARY KEY (`candidate_id`,`group_id`,`class`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Job_Assignment`
--

DROP TABLE IF EXISTS `Job_Assignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Job_Assignment` (
  `group` int NOT NULL,
  `class` int NOT NULL,
  `job` varchar(45) DEFAULT NULL,
  PRIMARY KEY (`group`,`class`),
  KEY `job_fk_idx` (`class`,`job`),
  KEY `job_idx` (`job`),
  KEY `job_class_idx` (`job`,`class`),
  CONSTRAINT `job_fk` FOREIGN KEY (`job`, `class`) REFERENCES `job_descriptions` (`title`, `class_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `job_descriptions`
--

DROP TABLE IF EXISTS `job_descriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `job_descriptions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `file_path` varchar(255) NOT NULL,
  `uploaded_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `class_id` int NOT NULL,
  `extracted_text` mediumtext,
  `keywords` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `title_class_unique` (`title`,`class_id`),
  KEY `job_descriptions_class_fk_idx` (`class_id`),
  CONSTRAINT `job_descriptions_class_fk` FOREIGN KEY (`class_id`) REFERENCES `Moderator` (`crn`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Moderator`
--

DROP TABLE IF EXISTS `Moderator`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Moderator` (
  `id` int NOT NULL AUTO_INCREMENT,
  `admin_email` varchar(45) NOT NULL,
  `crn` int NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `crn_UNIQUE` (`crn`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ClassCodes`
--
-- The code a student types to join a class, one per CRN. Written the first
-- time the professor asks for it and replaced on regenerate. Added by
-- migrations/014-class-codes.sql; keep the two in step.
--

DROP TABLE IF EXISTS `ClassCodes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ClassCodes` (
  `crn` int NOT NULL,
  `code` char(6) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`crn`),
  UNIQUE KEY `code_UNIQUE` (`code`),
  CONSTRAINT `ClassCodes_ibfk_1` FOREIGN KEY (`crn`) REFERENCES `Moderator` (`crn`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Notes`
--

DROP TABLE IF EXISTS `Notes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_email` varchar(255) NOT NULL,
  `content` text NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `user_email` (`user_email`),
  CONSTRAINT `notes_ibfk_1` FOREIGN KEY (`user_email`) REFERENCES `Users` (`email`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Offers`
--

DROP TABLE IF EXISTS `Offers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Offers` (
  `class_id` int NOT NULL,
  `group_id` int NOT NULL,
  `candidate_id` int NOT NULL,
  `status` enum('pending','accepted','rejected') NOT NULL DEFAULT 'pending',
  `id` int NOT NULL AUTO_INCREMENT,
  PRIMARY KEY (`id`),
  -- One offer per group per section. Without this, two members clicking submit
  -- at the same moment inserted two pending rows and the professor's list showed
  -- the group twice; accepting one left the other pending for the rest of class.
  -- createOffer relies on this key to upsert. See migrations/002.
  UNIQUE KEY `uniq_offer_per_group` (`class_id`, `group_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Progress`
--

DROP TABLE IF EXISTS `Progress`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Progress` (
  `crn` int NOT NULL,
  `group_id` int NOT NULL,
  `step` enum('none','job_description','res_1','res_2','interview','offer','employer') DEFAULT NULL,
  `email` varchar(45) NOT NULL,
  PRIMARY KEY (`email`),
  UNIQUE KEY `email_UNIQUE` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Resume`
--

DROP TABLE IF EXISTS `Resume`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Resume` (
  `student_id` int NOT NULL,
  `group_id` int NOT NULL,
  `class` int NOT NULL,
  `timespent` int NOT NULL,
  `resume_number` int NOT NULL,
  `vote` enum('yes','no','unanswered') NOT NULL,
  -- GROUP-level, not per student, despite the per-student row grain. `checked`
  -- is "this group shortlisted this resume": the `check` socket handler updates
  -- every row for (group_id, class, resume_number) with no student_id, so one
  -- member ticking the box ticks it for the team, which is the point. The value
  -- is therefore duplicated across the group's rows.
  -- Read it as MAX(checked) GROUP BY resume_number. Taking it off a single row
  -- is how a student who votes after the group shortlisted a resume — their new
  -- row carries the DEFAULT 0 — unticks it for everyone. migrations/003 brings
  -- existing rows back into line.
  `checked` tinyint(1) NOT NULL DEFAULT '0',
  `id` int NOT NULL AUTO_INCREMENT,
  PRIMARY KEY (`id`),
  -- One row per student per resume. The vote writer uses ON DUPLICATE KEY
  -- UPDATE, which silently did nothing without this: the only keys were the
  -- auto-increment id and a non-unique index, so every submission appended a
  -- row and the group's tally counted the same student repeatedly.
  UNIQUE KEY `uniq_resume_vote` (`student_id`, `group_id`, `class`, `resume_number`),
  KEY `student_id` (`student_id`),
  -- The vote INSERT and the `check` socket handler find a group's rows for one
  -- resume by these columns. migrations/007.
  KEY `group_resume` (`group_id`, `class`, `resume_number`),
  CONSTRAINT `Resume_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Resume_pdfs`
--

DROP TABLE IF EXISTS `Resume_pdfs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Resume_pdfs` (
  `file_path` varchar(255) NOT NULL,
  `uploaded_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `title` varchar(255) NOT NULL,
  `id` int NOT NULL AUTO_INCREMENT,
  `class_id` int NOT NULL,
  `extracted_text` mediumtext,
  PRIMARY KEY (`id`),
  UNIQUE KEY `title_class_unique` (`title`,`class_id`),
  KEY `resume_pdfs_class_fk_idx` (`class_id`),
  CONSTRAINT `resume_pdfs_class_fk` FOREIGN KEY (`class_id`) REFERENCES `Moderator` (`crn`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `Users`
--

DROP TABLE IF EXISTS `Users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `f_name` varchar(50) DEFAULT NULL,
  `l_name` varchar(50) DEFAULT NULL,
  `email` varchar(100) NOT NULL,
  `affiliation` enum('student','admin','none') NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `group_id` int DEFAULT NULL,
  `class` int DEFAULT NULL,
  `current_page` enum('dashboard','resumepage','resumepage2','jobdes','interviewpage','makeofferpage') DEFAULT NULL,
  `seen` tinyint NOT NULL DEFAULT '0',
  `present_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `WaitingFacts`
--

DROP TABLE IF EXISTS `WaitingFacts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `WaitingFacts` (
  `class_id` int NOT NULL,
  `one` text,
  `two` text,
  `three` text,
  PRIMARY KEY (`class_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2025-11-19 11:04:43
