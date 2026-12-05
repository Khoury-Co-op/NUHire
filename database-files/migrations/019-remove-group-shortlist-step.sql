-- migrate:up
-- 019: removes the group shortlist step. A group now goes from its resume
-- review straight to interviews, and its interview candidates are ranked from
-- its resume votes, so `res_2` (`Progress`, `Step_Completion`) and
-- `resumepage2` (`Users.current_page`) no longer name anything.
--
-- Rows still on the removed step are moved, not lost: a student at `res_2` or
-- `resumepage2` is put on interviews, the step they would reach next. Their
-- `res_2` completions are deleted, since no gate reads them any more.
--
-- `GroupConfirmations` and `Resume.checked` are left in place, though nothing
-- writes either any more.
--
-- Safe to run twice: the UPDATEs and the DELETE find nothing the second time,
-- and each MODIFY redefines the column as it already is.

UPDATE `Progress` SET `step` = 'interview' WHERE `step` = 'res_2';
DELETE FROM `Step_Completion` WHERE `step` = 'res_2';
UPDATE `Users` SET `current_page` = 'interviewpage' WHERE `current_page` = 'resumepage2';

ALTER TABLE `Progress`
  MODIFY `step` enum('none','job_description','res_1','interview','offer','employer') DEFAULT NULL;
ALTER TABLE `Step_Completion`
  MODIFY `step` enum('none','job_description','res_1','interview','offer','employer') NOT NULL;
ALTER TABLE `Users`
  MODIFY `current_page` enum('dashboard','resumepage','jobdes','interviewpage','makeofferpage') DEFAULT NULL;

-- migrate:down
