import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { Pool, RowDataPacket } from 'mysql2';
import { dbErrorStatus } from '../config/database';
import { decidedShortlist } from '../config/groupVoteState';
import { isVoteError } from '../config/votes';

export class CandidateController {
  constructor(private db: Pool) {}

  // The group comes from the login, so a student only ever sees their own
  // group's candidates.
  getShortlist = async (req: AuthRequest, res: Response): Promise<void> => {
    const groupId = req.user?.group_id;
    const classId = req.user?.class;
    if (!groupId || !classId) {
      res.status(400).json({ error: 'You are not assigned to a group yet' });
      return;
    }

    try {
      const shortlist = await decidedShortlist(this.db, classId, groupId);
      if (isVoteError(shortlist)) {
        res.status(shortlist.status).json({ error: shortlist.error });
        return;
      }
      res.json(shortlist);
    } catch (err) {
      console.error(`Error ranking the shortlist for group ${groupId}, class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to load the interview candidates' });
    }
  };

  // The candidates a professor can name in a popup to these groups: the ones
  // each group interviews. A group still voting on resumes has none yet.
  // requireClassModerator has already checked the class id.
  getCandidatesByGroups = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.params.classId);
    const groupIds = req.params.groupIds.split(',').map(Number);
    if (!groupIds.every(Number.isInteger)) {
      res.status(400).json({ error: 'Group ids must be numbers' });
      return;
    }

    try {
      const shortlists = await Promise.all(
        groupIds.map((groupId) => decidedShortlist(this.db, classId, groupId))
      );
      const resumeIds = [
        ...new Set(shortlists.flatMap((shortlist) => (isVoteError(shortlist) ? [] : shortlist))),
      ];
      if (resumeIds.length === 0) {
        res.json([]);
        return;
      }

      const [candidates] = await this.db.promise().query<RowDataPacket[]>(
        `SELECT c.resume_id AS id, c.f_name, c.l_name, c.resume_id, r.title
           FROM Candidates c
           JOIN Resume_pdfs r ON c.resume_id = r.id
          WHERE c.resume_id IN (?)
          ORDER BY c.f_name, c.l_name`,
        [resumeIds]
      );
      res.json(candidates);
    } catch (err) {
      console.error(`Error fetching candidates for groups ${groupIds} in class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch candidates' });
    }
  };

  getCandidatesByClass = (req: AuthRequest, res: Response): void => {
    const { classId } = req.params;

    const query = `
      SELECT DISTINCT 
        c.resume_id as id, 
        c.f_name, 
        c.l_name, 
        c.resume_id,
        r.title
      FROM Candidates c
      INNER JOIN Resume_pdfs r ON c.resume_id = r.id
      INNER JOIN Resume res ON res.resume_number = c.resume_id
      INNER JOIN Users u ON res.student_id = u.id
      WHERE u.class = ?
      ORDER BY c.f_name, c.l_name
    `;

    this.db.query(query, [classId], (err, results) => {
      if (err) {
        console.error('Error fetching candidates by class:', err);
        res.status(500).json({ error: 'Failed to fetch candidates' });
        return;
      }

      res.json(results);
    });
  };

  getCandidateByResumeNumber = (req: AuthRequest, res: Response): void => {
    const { resume_number } = req.params;
    this.db.query(
      'SELECT * FROM Candidates WHERE resume_id = ?',
      [resume_number],
      (err, results: any[]) => {
        if (err) {
          console.error(`Error fetching candidate for resume ${resume_number}:`, err);
          res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch candidate' });
          return;
        }
        if (results.length === 0) {
          res.status(404).json({ error: 'Candidate not found' });
          return;
        }
        res.json(results[0]);
      }
    );
  };

  getCandidateByResumeNumberWithFile = (req: AuthRequest, res: Response): void => {
    const { resume_number } = req.params;

    const query = `
    SELECT 
      c.*,
      r.file_path,
      r.title
    FROM Candidates c
    LEFT JOIN Resume_pdfs r ON c.resume_id = r.id
    WHERE c.resume_id = ?
  `;

    this.db.query(query, [resume_number], (err, results: any[]) => {
      if (err) {
        console.error(`Error fetching candidate file for resume ${resume_number}:`, err);
        res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch candidate' });
        return;
      }
      // A 404 lets interview-stage/page.tsx drop the candidate; an empty 200
      // would render a card with every field undefined.
      if (results.length === 0) {
        res.status(404).json({ error: 'Candidate not found' });
        return;
      }
      res.json(results[0]);
    });
  };
}
