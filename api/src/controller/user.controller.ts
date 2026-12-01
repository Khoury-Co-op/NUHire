import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { Pool, RowDataPacket } from 'mysql2';
import { Server as SocketIOServer } from 'socket.io';
import { emitToClassModerators, markPresent } from '../config/socket';

export class UserController {
  constructor(
    private db: Pool,
    private io: SocketIOServer
  ) {}

  // Completes signup for the logged-in user. The row already exists by the
  // time this runs: the Keycloak callback inserts it with affiliation 'none',
  // and the instructor's CSV import creates students ahead of time. So this
  // only fills in names and, for emails listed in Moderator, promotes to admin.
  //
  // The email comes from the session, and the requested affiliation is only
  // granted once it checks out: admin needs a Moderator row, student a roster.
  createUser = async (req: AuthRequest, res: Response): Promise<void> => {
    const { First_name, Last_name, Affiliation } = req.body;
    const me = req.user!;

    if (!First_name || !Last_name || !Affiliation) {
      res.status(400).json({ error: 'First name, last name, and affiliation are required' });
      return;
    }

    const db = this.db.promise();
    let affiliation: 'student' | 'admin';

    if (Affiliation === 'admin') {
      try {
        const [rows] = await db.query<RowDataPacket[]>(
          'SELECT crn FROM Moderator WHERE admin_email = ? LIMIT 1',
          [me.email]
        );
        if (rows.length === 0) {
          res.status(403).json({ error: 'Please use an instructor email to sign up.' });
          return;
        }
      } catch (err) {
        console.error('Database error during moderator lookup:', err);
        res.status(500).json({ error: 'Failed to verify instructor status' });
        return;
      }
      affiliation = 'admin';
    } else if (Affiliation === 'student') {
      // Being on a roster is what makes someone a student, and the CSV import
      // is the only thing that puts a row on one. It sets both `affiliation`
      // and `class`, so either is proof. `class` is checked as well because
      // rows imported before that was true are still sitting at 'none' with a
      // class assigned, and rejecting them would strand a real student on the
      // signup form. A row with neither was auto-created at login and belongs
      // to nobody's class yet.
      if (me.affiliation !== 'student' && me.class == null) {
        res.status(404).json({
          error: 'Student not found. Please contact your instructor to be added to the class.',
          action: 'student_not_found',
        });
        return;
      }
      affiliation = 'student';
    } else {
      res.status(400).json({ error: 'Invalid affiliation' });
      return;
    }

    try {
      await db.query('UPDATE Users SET f_name = ?, l_name = ?, affiliation = ? WHERE email = ?', [
        First_name,
        Last_name,
        affiliation,
        me.email,
      ]);
    } catch (updateErr) {
      console.error('Failed to update user record:', updateErr);
      res.status(500).json({ error: 'Failed to update user' });
      return;
    }

    // Only the advisor's Manage Groups view cares, and only for the class this
    // student is in.
    if (me.class) {
      emitToClassModerators(this.io, this.db, me.class, 'userAdded');
    }

    res.status(200).json({
      message: 'User information updated successfully',
      action: 'updated',
      f_name: First_name,
      l_name: Last_name,
      email: me.email,
      affiliation,
    });
  };

  updateCurrentPage = async (req: AuthRequest, res: Response): Promise<void> => {
    const { page, user_email } = req.body;

    if (!page || !user_email) {
      res.status(400).json({ error: 'Page and email are required.' });
      return;
    }

    // Every student page calls this on mount, so it doubles as attendance for
    // a student whose socket arrived with no session and was never stamped.
    // Taken from the session, never from the body's email, and skipped once
    // stamped, so it is not a write per page load.
    const me = req.user;
    if (me?.affiliation === 'student' && !me.present_at) {
      await markPresent(this.io, this.db, me).catch((err) => {
        console.error(`Could not mark ${me.email} present:`, err);
      });
    }

    try {
      await this.db
        .promise()
        .query('UPDATE Users SET `current_page` = ? WHERE email = ?', [page, user_email]);
    } catch (err) {
      console.error('Database error:', err);
      res.status(500).json({ error: 'Failed to update current page.' });
      return;
    }
    res.json({ message: 'Page updated successfully!' });
  };

  updateUserSeen = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.isAuthenticated || !req.isAuthenticated()) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { email } = req.body;

    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }

    try {
      await this.db.promise().query('UPDATE Users SET `seen` = 1 WHERE email = ?', [email]);
    } catch (err) {
      console.error('Database error:', err);
      res.status(500).json({ error: 'Failed to update seen.' });
      return;
    }
    res.json({ message: 'Seen updated successfully!' });
  };

  // Answers only for the caller.
  check = async (req: AuthRequest, res: Response): Promise<void> => {
    const { email } = req.params;

    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }

    if (email !== req.user?.email) {
      res.status(403).json({ error: 'You can only check your own registration.' });
      return;
    }

    let rows: RowDataPacket[];
    try {
      [rows] = await this.db
        .promise()
        .query<RowDataPacket[]>('SELECT group_id, class AS class_id FROM Users WHERE email = ?', [
          email,
        ]);
    } catch (err) {
      console.error('Database error:', err);
      res.status(500).json({ error: 'Failed to check if email is within users.' });
      return;
    }

    if (rows.length === 0) {
      res.json({ exists: false });
      return;
    }

    res.json({
      exists: true,
      group_id: rows[0].group_id,
      class_id: rows[0].class_id,
    });
  };
}
