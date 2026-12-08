import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { dbErrorStatus } from '../config/database';
import { parseId } from '../config/parseId';
import { isVoteError } from '../config/votes';
import { VoteError } from '../models/Vote';
import { CandidateRepository } from '../repository/candidate.repository';

/** The resumes a group interviews, or why it has none yet. */
export type ShortlistOf = (classId: number, groupId: number) => Promise<number[] | VoteError>;

export class CandidateController {
  constructor(
    private candidates: CandidateRepository,
    private shortlistOf: ShortlistOf
  ) {}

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
      const shortlist = await this.shortlistOf(classId, groupId);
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
        groupIds.map((groupId) => this.shortlistOf(classId, groupId))
      );
      const resumeIds = [
        ...new Set(shortlists.flatMap((shortlist) => (isVoteError(shortlist) ? [] : shortlist))),
      ];
      res.json(await this.candidates.listed(resumeIds));
    } catch (err) {
      console.error(`Error fetching candidates for groups ${groupIds} in class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch candidates' });
    }
  };

  getCandidatesByClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = parseId(req.params.classId);
    if (classId === null) {
      res.status(400).json({ error: 'Class id must be a number' });
      return;
    }

    try {
      res.json(await this.candidates.votedOnInClass(classId));
    } catch (err) {
      console.error(`Error fetching candidates for class ${classId}:`, err);
      res.status(500).json({ error: 'Failed to fetch candidates' });
    }
  };

  getCandidateByResumeNumber = async (req: AuthRequest, res: Response): Promise<void> => {
    const resumeId = parseId(req.params.resume_number);
    if (resumeId === null) {
      res.status(400).json({ error: 'Resume number must be a number' });
      return;
    }

    try {
      const candidate = await this.candidates.byResumeId(resumeId);
      if (!candidate) {
        res.status(404).json({ error: 'Candidate not found' });
        return;
      }
      res.json(candidate);
    } catch (err) {
      console.error(`Error fetching candidate for resume ${resumeId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch candidate' });
    }
  };

  getCandidateByResumeNumberWithFile = async (req: AuthRequest, res: Response): Promise<void> => {
    const resumeId = parseId(req.params.resume_number);
    if (resumeId === null) {
      res.status(400).json({ error: 'Resume number must be a number' });
      return;
    }

    try {
      // A 404 lets interview-stage/page.tsx drop the candidate; an empty 200
      // would render a card with every field undefined.
      const candidate = await this.candidates.withFile(resumeId);
      if (!candidate) {
        res.status(404).json({ error: 'Candidate not found' });
        return;
      }
      res.json(candidate);
    } catch (err) {
      console.error(`Error fetching candidate file for resume ${resumeId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch candidate' });
    }
  };
}
