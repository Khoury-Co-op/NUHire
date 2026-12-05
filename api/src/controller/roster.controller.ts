import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { dbErrorStatus } from '../config/database';
import { GroupsRepository } from '../repository/groups.repository';

export class RosterController {
  constructor(private groups: GroupsRepository) {}

  getStudentsByClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.params.classId);
    if (!Number.isInteger(classId) || classId <= 0) {
      res.status(400).json({ error: 'Invalid class' });
      return;
    }
    try {
      res.json(await this.groups.roster(classId));
    } catch (err) {
      console.error(`Error fetching the roster for class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to fetch students' });
    }
  };
}
