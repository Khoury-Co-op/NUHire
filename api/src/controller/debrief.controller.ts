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
    await this.send(classId, res);
  };

  // For the professor's present mode. The route's requireClassModerator has
  // already checked this admin teaches the class in the URL.
  getClassDebriefFor = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.params.classId);
    if (!Number.isInteger(classId) || classId <= 0) {
      res.status(400).json({ error: 'Invalid class' });
      return;
    }
    await this.send(classId, res);
  };

  private async send(classId: number, res: Response): Promise<void> {
    try {
      res.json(await this.debrief.forClass(classId));
    } catch (err) {
      console.error(`Error building the debrief for class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Failed to load the class results' });
    }
  }
}
