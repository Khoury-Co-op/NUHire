import { Response } from 'express';
import { dbErrorStatus } from '../config/database';
import { AuthRequest } from '../models/AuthRequest';
import { SESSION_MODES, isSessionMode } from '../models/ClassSession';
import { SessionRepository } from '../repository/session.repository';

// requireClassModerator has already checked that the class in the URL is an
// integer and that the caller teaches it, so the id is safe to use as is.
const classIdOf = (req: AuthRequest): number => Number(req.params.classId);

export class SessionController {
  constructor(private sessions: SessionRepository) {}

  start = async (req: AuthRequest, res: Response): Promise<void> => {
    const { mode } = req.body ?? {};
    if (!isSessionMode(mode)) {
      res.status(400).json({ error: `Mode must be one of: ${SESSION_MODES.join(', ')}` });
      return;
    }

    try {
      const session = await this.sessions.start(classIdOf(req), mode);
      if (!session) {
        res.status(409).json({ error: 'This class already has a live session' });
        return;
      }
      res.status(201).json(session);
    } catch (error) {
      console.error('Error starting session:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to start session' });
    }
  };

  end = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!(await this.sessions.end(classIdOf(req)))) {
        res.status(404).json({ error: 'This class has no live session' });
        return;
      }
      res.json({ message: 'Session ended' });
    } catch (error) {
      console.error('Error ending session:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to end session' });
    }
  };

  // A class with no live session is a normal answer, so it is 200 with null:
  // a dashboard polling for it would otherwise log a 404 every time.
  getLive = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      res.json(await this.sessions.findLive(classIdOf(req)));
    } catch (error) {
      console.error('Error fetching live session:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to fetch session' });
    }
  };

  releaseResults = async (req: AuthRequest, res: Response): Promise<void> => {
    const sessionId = Number(req.params.sessionId);
    if (!Number.isInteger(sessionId)) {
      res.status(400).json({ error: 'Invalid session' });
      return;
    }

    try {
      const outcome = await this.sessions.releaseResults(classIdOf(req), sessionId);
      if (outcome === 'missing') {
        res.status(404).json({ error: 'This class has no such session' });
        return;
      }
      if (outcome === 'not_latest') {
        res.status(409).json({ error: "Only the newest session's results can be released" });
        return;
      }
      res.json({ message: 'Results released' });
    } catch (error) {
      console.error('Error releasing results:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to release results' });
    }
  };

  list = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      res.json(await this.sessions.list(classIdOf(req)));
    } catch (error) {
      console.error('Error listing sessions:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to list sessions' });
    }
  };
}
