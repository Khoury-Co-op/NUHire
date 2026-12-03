import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { dbErrorStatus } from '../config/database';
import { DebriefRepository } from '../repository/debrief.repository';

export class DebriefController {
  constructor(private debrief: DebriefRepository) {}

  // The class comes from the session, never the URL, so a student only ever
  // sees their own section's results.
  getClassDebrief = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = req.user?.class;
    if (!classId) {
      res.status(409).json({ error: 'You are not in a class yet' });
      return;
    }
    try {
      res.json(await this.debrief.forClass(classId));
    } catch (err) {
      console.error(`Error building the debrief for class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to load the class results' });
    }
  };
}
