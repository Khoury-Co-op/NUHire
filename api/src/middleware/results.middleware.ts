import { Response, NextFunction } from 'express';
import { dbErrorStatus } from '../config/database';
import { AuthRequest } from '../models/AuthRequest';
import { SessionRepository } from '../repository/session.repository';

// Results stay hidden from students until the professor releases them for the
// class's newest session, so a released past session does not reveal the
// results of a newer one. A class that has never had a session has nothing
// released.
export const requireResultsReleased =
  (sessions: SessionRepository) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const classId = req.user?.class;
    if (!classId) {
      res.status(409).json({ error: 'You are not in a class yet' });
      return;
    }

    try {
      const session = await sessions.findLatest(classId);
      if (!session?.resultsReleasedAt) {
        res.status(409).json({ error: 'Results not released yet', resultsReleased: false });
        return;
      }
      next();
    } catch (err) {
      console.error('Error checking whether results are released:', err);
      res
        .status(dbErrorStatus(err))
        .json({ error: 'Could not check whether results are released' });
    }
  };
