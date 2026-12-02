import { Response } from 'express';
import { Pool } from 'mysql2';
import { Server as SocketIOServer } from 'socket.io';
import { AuthRequest } from '../models/AuthRequest';
import { JoinClassConfirmNeeded } from '../models/ClassCode';
import { isAdmin } from '../models/User';
import { normalizeClassCode } from '../config/classCode';
import { dbErrorStatus } from '../config/database';
import {
  RES_REVIEW_BARRIER_STEP,
  broadcastGroupBarrier,
  emitToClassModerators,
} from '../config/socket';
import { ClassCodeRepository } from '../repository/classCode.repository';

export class ClassCodeController {
  // `db` is only for the socket helpers, which still run on mysql2.
  constructor(
    private codes: ClassCodeRepository,
    private db: Pool,
    private io: SocketIOServer
  ) {}

  // requireClassModerator has already checked the caller teaches this class.
  getClassCode = async (req: AuthRequest, res: Response): Promise<void> => {
    const crn = Number(req.params.class_id);
    try {
      const code = await this.codes.getOrCreate(crn);
      res.json({ classId: crn, code });
    } catch (err) {
      console.error(`Could not get the class code for ${crn}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Could not load the class code' });
    }
  };

  regenerateClassCode = async (req: AuthRequest, res: Response): Promise<void> => {
    const crn = Number(req.params.class_id);
    try {
      const code = await this.codes.replace(crn);
      res.json({ classId: crn, code });
    } catch (err) {
      console.error(`Could not regenerate the class code for ${crn}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Could not make a new class code' });
    }
  };

  // A student moves themself into the class a code belongs to, ungrouped, so the
  // professor places them. One class at a time: leaving the old class needs an
  // explicit confirm, because it also takes them out of their group.
  joinClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const me = req.user!;
    if (isAdmin(me)) {
      res.status(403).json({ error: 'Only students can join a class with a code.' });
      return;
    }

    const code = normalizeClassCode(req.body?.code);
    if (!code) {
      res.status(400).json({ error: 'Enter the 6-character class code your professor gave you.' });
      return;
    }
    const confirmed = req.body?.confirm === true;

    try {
      const newClass = await this.codes.findClass(code);
      if (newClass === null) {
        res.status(404).json({
          error:
            'That class code is not valid. It may have been replaced; ask your professor for the current code.',
        });
        return;
      }
      const oldClass = me.class == null ? null : Number(me.class);
      const oldGroup = me.group_id == null ? null : Number(me.group_id);

      if (oldClass === newClass) {
        // Rows imported before the CSV set `affiliation` sit at 'none' with a
        // class (see createUser). Grant the role but keep their group.
        if (me.affiliation !== 'student') await this.codes.makeStudent(me.id);
        res.json({ message: 'You are already in this class.', classId: newClass, changed: false });
        return;
      }

      if (oldClass !== null && oldClass !== newClass && !confirmed) {
        const body: JoinClassConfirmNeeded = {
          error: `You are in class ${oldClass}. Joining this class removes you from that class and from your group.`,
          requiresConfirm: true,
          currentClass: oldClass,
        };
        res.status(409).json(body);
        return;
      }

      await this.codes.moveToClass(me.id, newClass);

      this.announceMove(me.email, oldClass, oldGroup, newClass);
      res.json({ message: 'You joined the class.', classId: newClass, changed: true });
    } catch (err) {
      console.error(`Could not join ${me.email} to a class by code:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Could not join the class. Try again.' });
    }
  };

  // Fire-and-forget, like GroupController.recountBarrier: the move is committed
  // and the student told, so a failed notification must not become a 500.
  private announceMove(
    email: string,
    oldClass: number | null,
    oldGroup: number | null,
    newClass: number
  ): void {
    if (oldClass !== null && oldGroup !== null) {
      this.io
        .to(`group_${oldGroup}_class_${oldClass}`)
        .emit('studentRemovedFromGroup', { email, groupId: oldGroup, classId: oldClass });
      // The old group may have been waiting only on this student.
      broadcastGroupBarrier(this.io, this.db, oldClass, oldGroup, RES_REVIEW_BARRIER_STEP).catch(
        (err) => {
          console.error(`Error recounting the barrier for group ${oldGroup}/${oldClass}:`, err);
        }
      );
    }
    if (oldClass !== null && oldClass !== newClass) {
      emitToClassModerators(this.io, this.db, oldClass, 'userAdded');
    }
    emitToClassModerators(this.io, this.db, newClass, 'userAdded');
  }
}
