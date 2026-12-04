// src/controller/facts.controller.ts
import { Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { AuthRequest } from '../models/AuthRequest';
import { dbErrorStatus } from '../config/database';
import { parseId } from '../config/parseId';
import { User, isAdmin } from '../models/User';
import { FactsRepository } from '../repository/facts.repository';
import { ModeratorRepository } from '../repository/moderator.repository';

export class FactsController {
  constructor(
    private facts: FactsRepository,
    private moderators: ModeratorRepository,
    private io: SocketIOServer
  ) {}

  getFacts = async (req: AuthRequest, res: Response): Promise<void> => {
    const user: User = req.user!;
    // admin's class comes from the URL (can get any of their class), and student only sees their own class
    const classId = isAdmin(user) ? parseId(req.params.class_id) : (user.class ?? null);

    if (classId === null) {
      res.json([]);
      return;
    }

    try {
      // admin can't get a class that's not theirs
      if (isAdmin(user) && !(await this.moderators.teaches(user.email, classId))) {
        res.status(403).json({ error: 'Forbidden: not your class' });
        return;
      }
      const facts = await this.facts.findByClass(classId);
      // An empty array, not null, is what a class with no facts has always got.
      res.json(facts ?? []);
    } catch (error) {
      console.error('Error fetching facts:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to fetch facts' });
    }
  };

  newFacts = async (req: AuthRequest, res: Response): Promise<void> => {
    const user: User = req.user!;
    const classId = parseId(req.params.class_id);
    const { one = null, two = null, three = null } = req.body;
    if (classId === null) {
      res.status(400).json({ error: 'Invalid class id' });
      return;
    }
    if ([one, two, three].some((fact) => fact !== null && typeof fact !== 'string')) {
      res.status(400).json({ error: 'Facts must be text' });
      return;
    }

    try {
      if (!(await this.moderators.teaches(user.email, classId))) {
        res.status(403).json({ error: 'Forbidden: not your class' });
        return;
      }
      await this.facts.save(classId, { one, two, three });
      this.io.to(`class_${classId}`).emit('factsUpdated');
      res.status(200).json({ message: 'Facts saved successfully' });
    } catch (error) {
      console.error('Error saving facts:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to save facts' });
    }
  };
}
