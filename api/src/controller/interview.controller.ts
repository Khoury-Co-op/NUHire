import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { Pool, RowDataPacket } from 'mysql2';
import { Server as SocketIOServer } from 'socket.io';
import { dbErrorStatus } from '../config/database';
import { gateMemberIds } from '../config/socket';
import { User } from '../models/User';
import { Verdict, VERDICTS } from '../models/InterviewVerdict';
import { InterviewRatingsRepository } from '../repository/interviewRatings.repository';

type SessionStudent = { id: number; groupId: number; classId: number };

// Who a rating or a finish belongs to, from the session rather than the request
// body, so a student cannot file one under a classmate. requireStep already
// refuses a student with no group; an admin skips that check and has none.
const sessionStudent = (req: AuthRequest): SessionStudent | null => {
  const user: User = req.user!;
  if (!user.group_id || !user.class) return null;
  return { id: user.id, groupId: user.group_id, classId: user.class };
};

// Far more than a job lists, and long enough for any one qualification; a
// bound so a client cannot fill the JSON column.
const MAX_HEARD = 30;
const MAX_QUALIFICATION_LENGTH = 200;

/** The qualifications a student ticked, or null when the body holds anything else. */
export const parseHeard = (heard: unknown): string[] | null => {
  if (heard === undefined) return [];
  if (!Array.isArray(heard) || heard.length > MAX_HEARD) return null;
  const valid = heard.every(
    (item) => typeof item === 'string' && item.length > 0 && item.length <= MAX_QUALIFICATION_LENGTH
  );
  return valid ? [...new Set(heard as string[])] : null;
};

export class InterviewController {
  constructor(
    private db: Pool,
    private io: SocketIOServer,
    private ratings: InterviewRatingsRepository
  ) {}

  getFinishedCount = async (req: AuthRequest, res: Response): Promise<void> => {
    const { group_id, class_id } = req.query;

    if (!group_id || !class_id) {
      res.status(400).json({ error: 'group_id and class_id are required' });
      return;
    }

    try {
      const { count } = await this.interviewProgress(String(class_id), String(group_id));
      res.json({ finishedCount: count });
    } catch (err) {
      console.error('Error counting finished interviews:', err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch finished count' });
    }
  };

  // How many of the members the interview gate waits for have finished, out of
  // how many. Only rows for those members count: a student moved out leaves
  // their row under the old group, and counting rows the total does not include
  // could push the count past it or stall it short.
  private async interviewProgress(
    classId: number | string,
    groupId: number | string
  ): Promise<{ count: number; total: number }> {
    const ids = await gateMemberIds(this.db, classId, groupId);
    if (ids.length === 0) return { count: 0, total: 0 };

    const [[row]] = await this.db.promise().query<RowDataPacket[]>(
      `SELECT COUNT(*) AS finishedCount
         FROM Interview_Status s
         JOIN Users u ON u.id = s.student_id AND u.group_id = s.group_id AND u.class = s.class
        WHERE s.group_id = ? AND s.class = ? AND s.finished = 1
          AND u.id IN (${ids.map(() => '?').join(',')})`,
      [groupId, classId, ...ids]
    );
    return { count: Number(row.finishedCount), total: ids.length };
  }

  updateFinishedStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    const { finished } = req.body;

    if (typeof finished === 'undefined') {
      res.status(400).json({ error: 'finished is required' });
      return;
    }

    const student = sessionStudent(req);
    if (!student) {
      res.status(409).json({ error: 'You are not assigned to a group yet' });
      return;
    }
    const { id, groupId, classId } = student;

    try {
      const promiseDb = this.db.promise();
      await promiseDb.query(
        `INSERT INTO Interview_Status (student_id, finished, group_id, class)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE finished = VALUES(finished), group_id = VALUES(group_id), class = VALUES(class)`,
        [id, !!finished, groupId, classId]
      );
      const { count, total } = await this.interviewProgress(classId, groupId);

      this.io
        .to(`group_${groupId}_class_${classId}`)
        .emit('interviewStatusUpdated', { count, total });
      res.json({ success: true });
    } catch (err) {
      console.error('Error updating interview finished status:', err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to update finished status' });
    }
  };

  // The total every group gate on the frontend compares against: the present
  // members, or the whole roster before anyone is stamped (see gateMemberIds).
  getGroupSize = async (req: AuthRequest, res: Response): Promise<void> => {
    const { group_id, class_id } = req.params;
    try {
      const members = await gateMemberIds(this.db, class_id, group_id);
      res.json({ group_id, count: members.length });
    } catch (err) {
      console.error('Error fetching group size:', err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch group size' });
    }
  };

  getInterviewsByGroup = (req: AuthRequest, res: Response): void => {
    const { group_id } = req.params;
    const { class: studentClass } = req.query;

    let query = 'SELECT * FROM InterviewPage WHERE group_id = ?';
    let params: any[] = [group_id];

    if (studentClass) {
      query = `
        SELECT r.*, u.f_name, u.l_name
        FROM InterviewPage r
        JOIN Users u ON r.student_id = u.id
        WHERE r.group_id = ? AND u.class = ?
      `;
      params = [group_id, studentClass];
    }

    this.db.query(query, params, (err, results) => {
      if (err) {
        console.error(`Error fetching interviews for group ${group_id}:`, err);
        res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch interviews' });
        return;
      }
      res.json(results);
    });
  };

  getInterviewPopup = (req: AuthRequest, res: Response): void => {
    const { resId, groupId, classId } = req.params;

    const query =
      'SELECT * FROM InterviewPopup WHERE candidate_id = ? AND group_id = ? AND class = ?';

    this.db.query(query, [resId, groupId, classId], (err, results: any[]) => {
      if (err) {
        console.error('Error fetching interview popup votes:', err);
        res.status(500).json({ error: 'Failed to fetch interview popup votes' });
        return;
      }

      const result = results[0] || {
        question1: 0,
        question2: 0,
        question3: 0,
        question4: 0,
      };

      res.json(result);
    });
  };

  // One student's Strong / Mixed / Weak call on one candidate, and the
  // qualifications they heard. A re-save replaces the earlier call.
  saveRating = async (req: AuthRequest, res: Response): Promise<void> => {
    const { candidate_id, verdict, heard } = req.body ?? {};

    if (!Number.isInteger(candidate_id) || candidate_id <= 0) {
      res.status(400).json({ error: 'candidate_id must be a positive integer' });
      return;
    }
    if (!(VERDICTS as readonly unknown[]).includes(verdict)) {
      res.status(400).json({ error: 'verdict must be strong, mixed or weak' });
      return;
    }
    const heardList = parseHeard(heard);
    if (!heardList) {
      res.status(400).json({ error: 'heard must be a short list of qualifications' });
      return;
    }

    const student = sessionStudent(req);
    if (!student) {
      res.status(409).json({ error: 'You are not assigned to a group yet' });
      return;
    }

    try {
      await this.ratings.save(
        { studentId: student.id, groupId: student.groupId, classId: student.classId },
        { candidate_id, verdict: verdict as Verdict, heard: heardList }
      );
      res.json({ success: true });
    } catch (err) {
      console.error('Error saving interview rating:', err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to save your rating' });
    }
  };

  // The caller's calls in their current group, so the interview page shows who
  // they have watched and resumes at the first candidate they have not.
  getMyVotes = async (req: AuthRequest, res: Response): Promise<void> => {
    const student = sessionStudent(req);
    if (!student) {
      res.status(409).json({ error: 'You are not assigned to a group yet' });
      return;
    }

    try {
      const rows = await this.ratings.listMine({
        studentId: student.id,
        groupId: student.groupId,
        classId: student.classId,
      });
      res.json(rows);
    } catch (err) {
      console.error('Error fetching own interview votes:', err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to load your saved ratings' });
    }
  };
}
