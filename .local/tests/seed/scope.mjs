// Rule 1 against the real API: a class comes from the session, never the URL.
// The waiting-room facts are the probe. A student asking for another class gets
// their own, and the advisor can neither read nor save a class they don't teach.

import { requestApi } from '../lib/login.mjs';
import { SIM } from '../lib/roster.mjs';

const sameFacts = (got) =>
  got?.one === SIM.facts.one && got?.two === SIM.facts.two && got?.three === SIM.facts.three;

async function otherClassFacts(conn) {
  const [rows] = await conn.query('SELECT one, two, three FROM WaitingFacts WHERE class_id = ?', [
    SIM.otherCrn,
  ]);
  return JSON.stringify(rows);
}

export async function verifyClassScope({ conn, config, sessions }) {
  const advisor = sessions.find((entry) => entry.account.role === 'advisor')?.session;
  const student = sessions.find(
    (entry) => entry.account.role !== 'advisor' && entry.session
  )?.session;
  if (!advisor || !student)
    return ['No advisor or student logged in, so class scope was not checked.'];

  const problems = [];
  const expectOwnFacts = async (who, session, classId) => {
    const res = await requestApi(config, session, 'GET', `/facts/get/${classId}`);
    const got = res.ok ? await res.json() : res.status;
    if (!sameFacts(got)) {
      problems.push(
        `${who} reading class ${classId}: got ${JSON.stringify(got)}, expected class ${SIM.crn}'s facts`
      );
    }
  };
  const expectForbidden = async (who, session, method, path, body) => {
    const { status } = await requestApi(config, session, method, path, body);
    if (status !== 403) problems.push(`${who} ${method} ${path}: answered ${status}, expected 403`);
  };

  await expectOwnFacts('advisor', advisor, SIM.crn);
  await expectOwnFacts('student', student, SIM.otherCrn);
  await expectForbidden('advisor', advisor, 'GET', `/facts/get/${SIM.otherCrn}`);

  const before = await otherClassFacts(conn);
  await expectForbidden('advisor', advisor, 'POST', `/facts/create/${SIM.otherCrn}`, {
    one: 'overwritten',
    two: 'overwritten',
    three: 'overwritten',
  });
  if ((await otherClassFacts(conn)) !== before) {
    problems.push(`class ${SIM.otherCrn}'s facts changed when the advisor tried to save them`);
  }
  return problems;
}
