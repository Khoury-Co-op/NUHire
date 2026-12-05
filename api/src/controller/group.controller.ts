import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { User, isAdmin } from '../models/User';
import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2';
import { Server as SocketIOServer } from 'socket.io';
import { PoolConnection } from 'mysql2/promise';
import {
  RES_REVIEW_BARRIER_STEP,
  announceStudentAdded,
  broadcastGroupBarrier,
  connectedEmails,
  moveStudentSockets,
  recountGroupGates,
  evaluateGroupBarrier,
} from '../config/socket';
import { STEP_ORDER, STEP_TO_ROUTE, leftmostStep, recordStep } from '../config/steps';
import { dbNow } from '../config/database';

// A student moved into a group arrives there now, whatever their stamp says.
// Kept, a stamp from before the new group's barrier released makes them look
// present all along: the barrier reads closed for a group already through it,
// and the student is never offered the catch-up. Someone never stamped stays
// unstamped, since they still have not shown up. The `?` takes dbNow().
const RESTAMP_ON_MOVE = 'present_at = IF(present_at IS NULL, NULL, ?)';

type CreatedGroup = { id: number; insertId: number };

export class GroupController {
  constructor(
    private db: Pool,
    private io: SocketIOServer
  ) {}

  // The group a student is in before a change moves them out of it, so that
  // group's barrier can be recounted too.
  private async currentGroupId(
    email: string,
    classId: number | string
  ): Promise<number | undefined> {
    const [rows] = await this.db
      .promise()
      .query<(RowDataPacket & Pick<User, 'group_id'>)[]>(
        'SELECT group_id FROM Users WHERE email = ? AND class = ?',
        [email, classId]
      );
    return rows[0]?.group_id ?? undefined;
  }

  // A moved or removed student's confirmation and step-completion rows describe
  // the group they LEFT. Left in place they are ignored by the current-member
  // joins, but the moment the student is moved back (a mis-click, undone) they
  // would reappear as already confirmed and already finished for a selection
  // they never saw. A failure is logged rather than thrown: the roster change
  // has already been made, and the recount after this still has to run.
  private async clearStaleMemberRows(
    email: string,
    classId: number | string,
    action: 'reassign' | 'remove'
  ): Promise<void> {
    const db = this.db.promise();
    try {
      await db.query(
        'DELETE gc FROM GroupConfirmations gc JOIN Users u ON u.id = gc.student_id WHERE u.email = ? AND u.class = ?',
        [email, classId]
      );
    } catch (error) {
      console.error(`Could not clear stale confirmations on ${action}:`, error);
    }
    try {
      await db.query(
        'DELETE sc FROM Step_Completion sc JOIN Users u ON u.id = sc.student_id WHERE u.email = ? AND u.class = ?',
        [email, classId]
      );
    } catch (error) {
      console.error(`Could not clear stale completions on ${action}:`, error);
    }
  }

  getGroups = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class: classId } = req.query;

    try {
      const [groups] = await this.db
        .promise()
        .query<(RowDataPacket & { group_id: number })[]>(
          'SELECT DISTINCT group_id FROM `GroupsInfo` WHERE class_id = ? ORDER BY group_id',
          [classId]
        );
      res.json(groups.map((group) => group.group_id));
    } catch (error) {
      console.error('Error fetching groups:', error);
      res.status(500).json({ error: 'Failed to fetch groups' });
    }
  };

  createGroups = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class_id, num_groups } = req.body;

    if (!class_id || !num_groups) {
      res.status(400).json({
        error: 'Missing required fields: class_id, num_groups',
      });
      return;
    }

    const db = this.db.promise();

    let existingGroupCount: number;
    try {
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT COUNT(*) as group_count FROM `GroupsInfo` WHERE class_id = ?',
        [class_id]
      );
      existingGroupCount = rows[0].group_count;
    } catch (err) {
      console.error('Error checking existing groups:', err);
      res.status(500).json({ error: 'Failed to check existing groups' });
      return;
    }

    if (existingGroupCount > 0) {
      res.status(400).json({
        error: 'Groups already exist for this class',
        existing_groups: existingGroupCount,
      });
      return;
    }

    // Each group is inserted on its own, and the reply counts the ones that
    // failed rather than failing the whole request.
    const inserts: Promise<CreatedGroup>[] = [];
    for (let i = 1; i <= num_groups; i++) {
      inserts.push(
        db
          .query<ResultSetHeader>(
            'INSERT INTO GroupsInfo (class_id, group_id, started) VALUES (?, ?, 0)',
            [class_id, i]
          )
          .then(
            ([result]) => ({ id: i, insertId: result.insertId }),
            (insertErr: Error) => Promise.reject({ id: i, error: insertErr.message })
          )
      );
    }

    const results = await Promise.allSettled(inserts);
    const successful = results
      .filter((r): r is PromiseFulfilledResult<CreatedGroup> => r.status === 'fulfilled')
      .map((r) => r.value);
    const failed = results
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => r.reason);

    if (failed.length > 0) {
      console.error(`Failed to create ${failed.length} groups:`, failed);
    }

    res.json({
      message: 'Groups created successfully',
      class_id: parseInt(class_id),
      groups_created: successful.length,
      groups_failed: failed.length,
      groups: successful,
    });
  };

  getStudentsByClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const { classId } = req.params;

    try {
      const [students] = await this.db
        .promise()
        .query<RowDataPacket[]>('SELECT * FROM Users WHERE class = ?', [classId]);
      res.json(students);
    } catch (err) {
      console.error('Error fetching students by class:', err);
      res.status(500).json({ error: 'Failed to fetch students' });
    }
  };

  reassignStudent = async (req: AuthRequest, res: Response): Promise<void> => {
    const { email, new_group_id, class_id } = req.body;

    if (!email || !new_group_id || !class_id) {
      res.status(400).json({
        error: 'Missing required fields: email, new_group_id, class_id',
      });
      return;
    }

    let studentGroupId: number | undefined;
    try {
      studentGroupId = await this.currentGroupId(email, class_id);
    } catch (lookupErr) {
      console.error('Error fetching student group:', lookupErr);
      res.status(500).json({ error: 'Failed to fetch student information' });
      return;
    }

    try {
      const [result] = await this.db
        .promise()
        .query<ResultSetHeader>(
          `UPDATE Users SET group_id = ?, ${RESTAMP_ON_MOVE} WHERE email = ? AND class = ?`,
          [new_group_id, dbNow(), email, class_id]
        );
      if (result.affectedRows === 0) {
        res.status(404).json({ error: 'Student not found in this class' });
        return;
      }
    } catch (err) {
      console.error('Error reassigning student to new group:', err);
      res.status(500).json({ error: 'Failed to reassign student' });
      return;
    }

    // The student's own sockets move first, so the old room's notice below
    // goes only to the teammates left behind, and the new room's reaches the
    // student as well.
    const moved = Boolean(studentGroupId) && Number(studentGroupId) !== Number(new_group_id);
    await moveStudentSockets(this.io, {
      email,
      classId: class_id,
      from: studentGroupId,
      to: new_group_id,
    });
    if (moved) {
      this.io.to(`group_${studentGroupId}_class_${class_id}`).emit('studentRemovedFromGroup', {
        email,
        groupId: studentGroupId,
        classId: class_id,
      });
    }
    announceStudentAdded(this.io, new_group_id, class_id);
    await this.clearStaleMemberRows(email, class_id, 'reassign');

    // The roster is what the barrier counts against, so a change to it can
    // open or close the gate, in the group joined and the group left.
    recountGroupGates(this.io, this.db, class_id, new_group_id);
    if (moved && studentGroupId) {
      recountGroupGates(this.io, this.db, class_id, studentGroupId);
    }

    res.json({
      message: 'Student reassigned successfully',
      email,
      new_group_id,
      class_id,
    });
  };

  removeFromGroup = async (req: AuthRequest, res: Response): Promise<void> => {
    const { email, class_id } = req.body;

    if (!email || !class_id) {
      res.status(400).json({
        error: 'Missing required fields: email, class_id',
      });
      return;
    }

    let studentGroupId: number | undefined;
    try {
      studentGroupId = await this.currentGroupId(email, class_id);
    } catch (lookupErr) {
      console.error('Error fetching student group:', lookupErr);
      res.status(500).json({ error: 'Failed to fetch student information' });
      return;
    }

    try {
      const [result] = await this.db
        .promise()
        .query<ResultSetHeader>('UPDATE Users SET group_id = NULL WHERE email = ? AND class = ?', [
          email,
          class_id,
        ]);
      if (result.affectedRows === 0) {
        res.status(404).json({ error: 'Student not found in this class' });
        return;
      }
    } catch (err) {
      console.error('Error removing student from group:', err);
      res.status(500).json({ error: 'Failed to remove student from group' });
      return;
    }

    if (studentGroupId) {
      this.io.to(`group_${studentGroupId}_class_${class_id}`).emit('studentRemovedFromGroup', {
        email,
        groupId: studentGroupId,
        classId: class_id,
      });
    }

    await this.clearStaleMemberRows(email, class_id, 'remove');

    // Removing the member a group was waiting on can complete it. The barrier
    // is a count against the roster, and nothing else recounts it, so without
    // this the remaining members stay blocked on someone who is no longer in
    // their group.
    if (studentGroupId) recountGroupGates(this.io, this.db, class_id, studentGroupId);

    res.json({
      message: 'Student removed from group successfully',
      email,
      class_id,
    });
  };

  // Start every group in the class that has not started yet, or just one, and
  // take attendance: whoever has the app open now counts toward the group's
  // gates, and anyone else counts once they connect. A stamp from some earlier
  // day would otherwise have the group wait for a student who is not in the
  // room. Groups already started keep theirs, so pressing Start All again
  // mid-class is harmless.
  //
  // One transaction, so a failure between the two cannot leave a started group
  // with nobody marked present.
  private async startGroups(classId: number | string, groupId?: number | string): Promise<void> {
    const oneGroup = groupId !== undefined;
    const online = [...(await connectedEmails(this.io))];

    const conn = await this.db.promise().getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE GroupsInfo g
           LEFT JOIN Users u ON u.class = g.class_id AND u.group_id = g.group_id
            SET g.started = 1, u.present_at = NULL
          WHERE g.class_id = ? AND g.started = 0 ${oneGroup ? 'AND g.group_id = ?' : ''}`,
        oneGroup ? [classId, groupId] : [classId]
      );
      if (online.length > 0) {
        await conn.query(
          `UPDATE Users SET present_at = ?
            WHERE class = ? AND present_at IS NULL AND email IN (${online.map(() => '?').join(',')})`,
          [dbNow(), classId, ...online]
        );
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  startAllGroups = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class_id } = req.body;

    if (!class_id) {
      res.status(400).json({
        error: 'Missing required field: class_id',
      });
      return;
    }

    try {
      await this.startGroups(class_id);
      this.io.to(`class_${class_id}`).emit('groupStartedClass');
      res.json({
        message: 'All groups started successfully',
        class_id,
      });
    } catch (err) {
      console.error('Error starting all groups:', err);
      res.status(500).json({ error: 'Failed to start all groups' });
    }
  };

  startGroup = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class_id, group_id } = req.body;

    if (!class_id || !group_id) {
      res.status(400).json({
        error: 'Missing required fields: class_id, group_id',
      });
      return;
    }

    try {
      await this.startGroups(class_id, group_id);
      this.io.to(`class_${class_id}`).emit('groupStartedGroup', { group_id });
      res.json({
        message: 'Group started successfully',
        class_id,
        group_id,
      });
    } catch (err) {
      console.error('Error starting group:', err);
      res.status(500).json({ error: 'Failed to start group' });
    }
  };

  getGroupStarted = async (req: AuthRequest, res: Response): Promise<void> => {
    const { classId, groupId } = req.params;

    try {
      const [rows] = await this.db
        .promise()
        .query<RowDataPacket[]>(
          'SELECT started FROM `GroupsInfo` WHERE class_id = ? AND group_id = ?',
          [classId, groupId]
        );
      if (rows.length === 0) {
        res.status(404).json({ error: 'Group not found' });
        return;
      }
      res.json({ started: rows[0].started });
    } catch (err) {
      console.error('Error checking if group is started:', err);
      res.status(500).json({ error: 'Failed to check group status' });
    }
  };

  getGroupsSeen = async (req: AuthRequest, res: Response): Promise<void> => {
    const { email } = req.query;

    try {
      const [rows] = await this.db
        .promise()
        .query<RowDataPacket[]>('SELECT seen FROM Users WHERE email = ?', [email]);
      if (rows.length === 0) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      res.json({ seen: rows[0].seen });
    } catch (err) {
      console.error('Error fetching groups seen status:', err);
      res.status(500).json({ error: 'Failed to fetch groups seen status' });
    }
  };

  createSingleGroup = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class_id, group_id } = req.body;

    if (!class_id || !group_id) {
      res.status(400).json({
        error: 'Missing required fields: class_id, group_id',
      });
      return;
    }

    try {
      await this.db
        .promise()
        .query('INSERT INTO GroupsInfo (class_id, group_id, started) VALUES (?, ?, 0)', [
          class_id,
          group_id,
        ]);
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
        res.status(409).json({ error: 'Group already exists' });
        return;
      }
      console.error('Error creating group:', err);
      res.status(500).json({ error: 'Failed to create group' });
      return;
    }

    res.json({
      message: 'Group created successfully',
      class_id: parseInt(class_id),
      group_id: parseInt(group_id),
    });
  };

  addStudent = async (req: AuthRequest, res: Response): Promise<void> => {
    const { email, class_id, group_id, f_name, l_name } = req.body;

    if (!email || !class_id || !group_id) {
      res.status(400).json({
        error: 'Missing required fields: email, class_id, group_id',
      });
      return;
    }

    const db = this.db.promise();

    let existingStudent: RowDataPacket | undefined;
    try {
      const [rows] = await db.query<RowDataPacket[]>('SELECT * FROM Users WHERE email = ?', [
        email,
      ]);
      existingStudent = rows[0];
    } catch (checkErr) {
      console.error('Error checking student:', checkErr);
      res.status(500).json({ error: 'Failed to check student' });
      return;
    }

    if (!existingStudent) {
      try {
        await db.query(
          "INSERT INTO Users (email, affiliation, class, group_id) VALUES (?, 'student', ?, ?)",
          [email, class_id, group_id]
        );
      } catch (insertErr) {
        console.error('Error creating student:', insertErr);
        res.status(500).json({ error: 'Failed to create student' });
        return;
      }

      announceStudentAdded(this.io, group_id, class_id);
      // A new member raises the group's total, so the barrier has to be
      // recounted against the roster it now has.
      recountGroupGates(this.io, this.db, class_id, group_id);

      res.status(201).json({
        message: 'Student created and added to group successfully',
        email,
        group_id,
        class_id,
        f_name,
        l_name,
        action: 'created',
      });
      return;
    }

    if (Number(existingStudent.class) === Number(class_id)) {
      res.status(409).json({ error: 'Student already exists in this class' });
      return;
    }

    try {
      const [result] = await db.query<ResultSetHeader>(
        `UPDATE Users SET class = ?, group_id = ?, ${RESTAMP_ON_MOVE} WHERE email = ?`,
        [class_id, group_id, dbNow(), email]
      );
      if (result.affectedRows === 0) {
        res.status(404).json({ error: 'Student not added' });
        return;
      }
    } catch (updateErr) {
      console.error('Error updating student:', updateErr);
      res.status(500).json({ error: 'Failed to add student to class and group' });
      return;
    }

    announceStudentAdded(this.io, group_id, class_id);
    recountGroupGates(this.io, this.db, class_id, group_id);

    res.json({
      message: 'Student added to group successfully',
      email,
      group_id,
      class_id,
      action: 'updated',
    });
  };

  deleteStudent = async (req: AuthRequest, res: Response): Promise<void> => {
    const { email, class_id } = req.body;

    if (!email || !class_id) {
      res.status(400).json({ error: 'Missing required fields: email, class_id' });
      return;
    }

    let studentGroupId: number | undefined;
    try {
      studentGroupId = await this.currentGroupId(email, class_id);
    } catch (lookupErr) {
      console.error('Error fetching student group:', lookupErr);
      res.status(500).json({ error: 'Failed to fetch student information' });
      return;
    }

    try {
      const [result] = await this.db
        .promise()
        .query<ResultSetHeader>('DELETE FROM Users WHERE email = ? AND class = ?', [
          email,
          class_id,
        ]);
      if (result.affectedRows === 0) {
        res.status(404).json({ error: 'Student not found' });
        return;
      }
    } catch (err) {
      console.error('Error deleting student:', err);
      res.status(500).json({ error: 'Failed to delete student' });
      return;
    }

    if (studentGroupId) recountGroupGates(this.io, this.db, class_id, studentGroupId);

    res.json({ message: 'Student deleted successfully', email, class_id });
  };

  getProgress = async (req: AuthRequest, res: Response): Promise<void> => {
    const { classId, groupId } = req.params;

    try {
      const [rows] = await this.db
        .promise()
        .query<RowDataPacket[]>('SELECT step FROM Progress WHERE crn = ? AND group_id = ?', [
          classId,
          groupId,
        ]);
      res.json({ progress: leftmostStep(rows.map((row) => row.step)) });
    } catch (err) {
      console.error('Error fetching group progress:', err);
      res.status(500).json({ error: 'Failed to fetch group progress' });
    }
  };

  // How many members of this group have finished a step, answered over HTTP,
  // so a client that missed the release event while its socket was down can
  // poll and recover on its own.
  getBarrierStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    const { classId, groupId } = req.params;
    const user: User = req.user!;
    const step = typeof req.query.step === 'string' ? req.query.step : RES_REVIEW_BARRIER_STEP;

    if (!(STEP_ORDER as readonly string[]).includes(step)) {
      res.status(400).json({ error: `Unknown step: ${step}` });
      return;
    }

    // A student may only read their own group. The params are client-supplied,
    // and without this check anyone could walk another section's group numbers
    // and watch who in it has finished.
    if (!isAdmin(user)) {
      const ownGroup =
        String(user.group_id) === String(groupId) && String(user.class) === String(classId);
      if (!ownGroup) {
        res.status(403).json({ error: 'Forbidden: that is not your group' });
        return;
      }
    }

    try {
      const status = await evaluateGroupBarrier(this.db, classId, groupId, step);
      res.json(status);
    } catch (error) {
      console.error('Error evaluating group barrier:', error);
      res.status(500).json({ error: 'Failed to evaluate group barrier' });
    }
  };

  getLiveClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const { classId } = req.params;

    // Joined on the student's current group, so rows left from an old group do not count.
    const query = `
      SELECT
        u.id,
        u.f_name,
        u.l_name,
        u.email,
        u.group_id,
        u.present_at,
        g.started,
        p.step,
        sc.completed_at AS review_completed_at,
        gc.confirmed_at
      FROM Users u
      -- Nothing makes (class_id, group_id) unique, so collapse duplicates rather
      -- than doubling every member of a duplicated group.
      LEFT JOIN (
        SELECT class_id, group_id, MAX(started) AS started
        FROM GroupsInfo
        GROUP BY class_id, group_id
      ) g ON g.class_id = u.class AND g.group_id = u.group_id
      LEFT JOIN Progress p ON p.email = u.email AND p.crn = u.class AND p.group_id = u.group_id
      LEFT JOIN Step_Completion sc
        ON sc.student_id = u.id AND sc.class = u.class AND sc.group_id = u.group_id AND sc.step = ?
      LEFT JOIN GroupConfirmations gc
        ON gc.student_id = u.id AND gc.class = u.class AND gc.group_id = u.group_id
      WHERE u.class = ? AND u.affiliation = 'student' AND u.group_id IS NOT NULL
      ORDER BY u.group_id, u.l_name, u.f_name
    `;

    let students: RowDataPacket[];
    try {
      [students] = await this.db
        .promise()
        .query<RowDataPacket[]>(query, [RES_REVIEW_BARRIER_STEP, classId]);
    } catch (err) {
      console.error('Error fetching live class view:', err);
      res.status(500).json({ error: 'Failed to fetch live class view' });
      return;
    }

    let online: Set<string>;
    try {
      online = await connectedEmails(this.io);
    } catch (error) {
      console.error('Error reading connected sockets:', error);
      res.status(500).json({ error: 'Failed to fetch live class view' });
      return;
    }

    res.json(students.map((student) => ({ ...student, online: online.has(student.email) })));
  };

  // The professor's way past a stuck group. Writes the step for every member,
  // records the barrier behind it as satisfied so nothing pulls them back, and
  // emits moveGroup to the room.
  //
  // `target_step` must be the step right after the group's current one (its
  // slowest member's, the number getProgress shows the professor). That is the
  // only move the clients can follow: each page's moveGroup handler navigates
  // only to its own successor, and useProgress redirects only a student who is
  // ahead of their server step. A group pushed two steps would ignore the emit
  // and stay put, while the professor got a 200 saying it worked.
  //
  // /jobdes and /makeOffer have no moveGroup listener, so job_description ->
  // res_1 and offer -> employer write the rows but nobody navigates.
  //
  // Works with nobody connected: the barrier is re-evaluated when a socket
  // joins the room, so a member who reconnects later finds their button
  // unlocked rather than being moved.
  forceAdvance = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class_id, group_id, target_step } = req.body;

    if (!class_id || !group_id || !target_step) {
      res.status(400).json({
        error: 'Missing required fields: class_id, group_id, target_step',
      });
      return;
    }

    const stepOrder: readonly string[] = STEP_ORDER;
    const targetIndex = stepOrder.indexOf(target_step);
    if (targetIndex <= 0) {
      // 'none' is index 0 and is not somewhere to send a group.
      res.status(400).json({
        error: `target_step must be one of: ${STEP_ORDER.slice(1).join(', ')}`,
      });
      return;
    }

    // Declared outside the try so `finally` can release it, but checked out
    // inside it: Express 4 does not catch a rejected promise, so a full pool
    // or a down database would otherwise leave the professor with no response.
    let conn: PoolConnection | undefined;

    try {
      conn = await this.db.promise().getConnection();
      await conn.beginTransaction();

      const [members] = await conn.query<(RowDataPacket & Pick<User, 'id' | 'email'>)[]>(
        "SELECT id, email FROM Users WHERE group_id = ? AND class = ? AND affiliation = 'student'",
        [group_id, class_id]
      );

      if (members.length === 0) {
        // Not an error the professor can fix by retrying, so say what is
        // actually wrong rather than reporting a success that moved nobody.
        await conn.rollback();
        res.status(404).json({
          error: `No students on the roster for group ${group_id} in class ${class_id}`,
        });
        return;
      }

      // Where the group is now, read in the same transaction as the write so
      // the step this decision is based on is the step that gets overwritten.
      // Same query and same reduction as getProgress, deliberately: the
      // advisor dashboard shows the professor that number, and what this
      // accepts has to line up with what they were just looking at.
      const [progressRows] = await conn.query<RowDataPacket[]>(
        'SELECT step FROM Progress WHERE crn = ? AND group_id = ?',
        [class_id, group_id]
      );
      const currentStep = leftmostStep(progressRows.map((row) => row.step));
      const nextStep: string | undefined = stepOrder[stepOrder.indexOf(currentStep) + 1];

      if (target_step !== nextStep) {
        // See the header comment: any other target writes rows the connected
        // clients will not act on, and reports success anyway. Say where the
        // group actually is and what the one accepted move is, so the advisor
        // can act on the refusal instead of pressing the same button again.
        await conn.rollback();
        res.status(400).json({
          error:
            nextStep === undefined
              ? `Group ${group_id} in class ${class_id} is already at the final step (${currentStep})`
              : `Group ${group_id} in class ${class_id} is at ${currentStep}; the only step it can be forced to is ${nextStep}`,
          current_step: currentStep,
          next_step: nextStep ?? null,
        });
        return;
      }

      await recordStep(conn, class_id, group_id, members, target_step);

      await conn.commit();
    } catch (error) {
      // `conn` is undefined when getConnection() itself was what failed, and
      // rollback can reject in its own right when the connection is the thing
      // that broke. Neither may escape this block: the whole point of the try
      // is that the professor gets a response, so the rollback failure is
      // logged and the 500 below still goes out.
      if (conn) {
        await conn.rollback().catch((rollbackError) => {
          console.error('Rollback failed after force-advance error:', rollbackError);
        });
      }
      console.error('Error force-advancing group:', error);
      res.status(500).json({ error: 'Failed to force-advance group' });
      return;
    } finally {
      conn?.release();
    }

    // Audit, not diagnostics: a teacher overriding a gate is a thing someone
    // will need to reconstruct afterwards when a group ends up somewhere
    // unexpected. One line per override, and overrides are rare.
    console.info(
      `[AUDIT] force-advance: ${req.user?.email} moved group ${group_id} in class ${class_id} to ${target_step}`
    );

    const roomId = `group_${group_id}_class_${class_id}`;
    this.io.to(roomId).emit('moveGroup', {
      classId: Number(class_id),
      groupId: Number(group_id),
      targetPage: STEP_TO_ROUTE[target_step],
    });

    // Also re-announce the res-review barrier. A member still sitting on
    // res-review with a disabled button is released by that event, not by
    // moveGroup, and the rows written above have just made it true.
    broadcastGroupBarrier(this.io, this.db, class_id, group_id, RES_REVIEW_BARRIER_STEP).catch(
      (error) => {
        console.error('Error re-announcing the barrier after force-advance:', error);
      }
    );

    res.json({
      message: 'Group force-advanced successfully',
      class_id,
      group_id,
      target_step,
      target_page: STEP_TO_ROUTE[target_step],
    });
  };
}
