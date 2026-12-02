-- migrate:up
-- 012: the ten default resumes are no longer sample data (OAS-401).
--
-- The screener sends a resume to Gemini only when its row is marked
-- `is_sample` or SCREENER_ALLOW_REAL_RESUMES is on. Rows queued before this
-- change marked the default resumes as samples, because they are seeded
-- files. Most of them carry realistic contact details and nothing shows they
-- were made up, so from now on only the fictional pack counts
-- (docs/ATS_DECISION.md). This clears the flag on rows already queued for a
-- default resume, so a pending one is refused rather than sent.
--
-- A finished screen keeps its score and summary: it has already been sent,
-- and clearing it would only take a result away from a group. The paths are
-- the ten in DEFAULT_RESUME_PDFS (api/src/config/database.ts) as of this
-- migration.
--
-- NOT destructive: it changes one flag and deletes nothing.
--
-- Safe to run twice: the second run finds no row still marked.

UPDATE `Screening_Results` sr
JOIN `Resume_pdfs` rp ON rp.`id` = sr.`resume_id`
SET sr.`is_sample` = 0
WHERE sr.`is_sample` = 1
  AND rp.`file_path` IN (
    'uploads/resumes/sample1.pdf',
    'uploads/resumes/sample2.pdf',
    'uploads/resumes/sample3.pdf',
    'uploads/resumes/sample4.pdf',
    'uploads/resumes/sample5.pdf',
    'uploads/resumes/sample6.pdf',
    'uploads/resumes/sample7.pdf',
    'uploads/resumes/sample8.pdf',
    'uploads/resumes/sample9.pdf',
    'uploads/resumes/sample10.pdf'
  );

-- migrate:down
