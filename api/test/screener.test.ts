import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient, GeminiHttpError } from '../src/config/gemini';
import { BASE_MS, MAX_CALLS, MAX_RETRY_AFTER_MS } from '../src/config/geminiRetry';
import {
  parseScreenerReply,
  realResumesAllowed,
  ScreenRequest,
  screenResume,
} from '../src/config/screener';
import { DbBool } from '../src/models/DbBool';
import { ScreeningRepository } from '../src/repository/screening.repository';
import { contactLeaks, NO_LEAKS } from './contactLeaks';

// Gemini is mocked throughout: no test here sends anything anywhere.

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

// Made up, but written to look like a real student's resume.
const REAL_LOOKING = `Jordan Rivera
12 Elm Street, Apt 3B, Boston, MA 02115 | (617) 555-0134 | jordan.rivera@example.com
linkedin.com/in/jordan-rivera | https://github.com/jrivera
EDUCATION
Northeastern University — B.S. Computer Science, GPA 3.85/4.00, 2021 – 2025
EXPERIENCE
Acme Robotics, Software Co-op, Jan 2024 – Jun 2024
Built REST APIs in Python and SQL; cut triage time by 30%.`;

const SCREEN = { classId: 101, jobId: 7, resumeId: 42, run: 2 };

const REQUEST: ScreenRequest = {
  screen: SCREEN,
  job: {
    title: 'Backend Co-op',
    text: 'Build REST APIs in Python.',
    keywords: ['Python', 'SQL', 'Docker'],
  },
  resume: { text: REAL_LOOKING, names: ['Jordan', 'Rivera'] },
};

const REPLY = {
  strengths: ['"Built REST APIs in Python and SQL" fits the backend work.'],
  gaps: ['No Docker, which the posting lists.'],
  score_explanation: 'Two of three keywords appear; Docker is missing.',
};

function setup(isSample: DbBool | null, ...replies: (string | Error)[]) {
  const generate = vi.fn<GeminiClient['generate']>();
  for (const reply of replies) {
    if (reply instanceof Error) generate.mockRejectedValueOnce(reply);
    else generate.mockResolvedValueOnce(reply);
  }
  const screening = {
    queueAssigned: vi.fn(),
    replaceJobKeywords: vi.fn(),
    fillDefaultKeywords: vi.fn(),
    nextPending: vi.fn(),
    inputsFor: vi.fn(),
    listForJob: vi.fn(),
    findOne: vi.fn(),
    assignedJobId: vi.fn(),
    finishedOwnReview: vi.fn(),
    isSample: vi.fn(async () => isSample),
    saveDone: vi.fn(async () => true),
    markFailed: vi.fn(async () => true),
    markRefused: vi.fn(async () => true),
    requeueRefused: vi.fn(async () => 0),
  } satisfies ScreeningRepository;
  // A backoff returns at once, and the jitter is fixed at half the ceiling.
  const sleep = vi.fn(async (_ms: number) => {});
  return { client: { generate }, screening, generate, sleep, random: () => 0.5 };
}

describe('screenResume: the real-resume guard', () => {
  it('refuses a real-looking resume not marked as a sample while the flag is off, sending nothing', async () => {
    const deps = setup(0, JSON.stringify(REPLY));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await screenResume({ ...deps, allowRealResumes: false }, REQUEST)).toBe('refused');
    expect(deps.generate).not.toHaveBeenCalled();
    expect(deps.screening.markRefused).toHaveBeenCalledWith(SCREEN);
    expect(deps.screening.markFailed).not.toHaveBeenCalled();
    expect(deps.screening.saveDone).not.toHaveBeenCalled();
  });

  it('is off by default: refuses with no flag set', async () => {
    const deps = setup(0, JSON.stringify(REPLY));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('SCREENER_ALLOW_REAL_RESUMES', '');

    expect(await screenResume(deps, REQUEST)).toBe('refused');
    expect(deps.generate).not.toHaveBeenCalled();
  });

  it('reads whether a resume is a sample from its queued row', async () => {
    const deps = setup(1, JSON.stringify(REPLY));
    expect(await screenResume({ ...deps, allowRealResumes: false }, REQUEST)).toBe('done');
    expect(deps.screening.isSample).toHaveBeenCalledWith(101, SCREEN);
  });

  it('sends a real resume once the flag is on', async () => {
    const deps = setup(0, JSON.stringify(REPLY));
    expect(await screenResume({ ...deps, allowRealResumes: true }, REQUEST)).toBe('done');
    expect(deps.generate).toHaveBeenCalledTimes(1);
  });

  it('turns on only for exactly "true"', () => {
    expect(realResumesAllowed({})).toBe(false);
    for (const value of ['', 'false', '1', 'yes', 'TRUE', ' true']) {
      expect(realResumesAllowed({ SCREENER_ALLOW_REAL_RESUMES: value })).toBe(false);
    }
    expect(realResumesAllowed({ SCREENER_ALLOW_REAL_RESUMES: 'true' })).toBe(true);
  });

  it('does nothing for a resume that was never queued', async () => {
    const deps = setup(null, JSON.stringify(REPLY));
    expect(await screenResume({ ...deps, allowRealResumes: true }, REQUEST)).toBe('not_queued');
    expect(deps.generate).not.toHaveBeenCalled();
    expect(deps.screening.markFailed).not.toHaveBeenCalled();
    expect(deps.screening.saveDone).not.toHaveBeenCalled();
  });
});

describe('screenResume: the call', () => {
  it('sends the stripped resume, with the job and the score from code in the instructions', async () => {
    const deps = setup(1, JSON.stringify(REPLY));
    await screenResume(deps, REQUEST);

    const [instructions, resume] = deps.generate.mock.calls[0];
    expect(contactLeaks(resume.text, REQUEST.resume.names)).toEqual(NO_LEAKS);
    expect(resume.text).toContain('Built REST APIs in Python and SQL');
    expect(instructions).toContain('# Resume screener');
    expect(instructions).toContain('Title: Backend Co-op');
    expect(instructions).toContain('Build REST APIs in Python.');
    expect(instructions).toContain(
      'Score: 67 out of 100 (2 of 3 keywords shown in experience, projects or education; ' +
        '0 only listed, counted as half).'
    );
    expect(instructions).toContain('Shown keywords: Python, SQL');
    expect(instructions).toContain('Missing keywords: Docker');
    expect(instructions).not.toContain('jordan.rivera@example.com');
  });

  it("stores the score from code and the reply's fields, whatever score Gemini adds", async () => {
    const deps = setup(1, JSON.stringify({ ...REPLY, score: 100 }));
    expect(await screenResume(deps, REQUEST)).toBe('done');
    expect(deps.screening.saveDone).toHaveBeenCalledWith(SCREEN, {
      score: 67,
      matched_keywords: ['Python', 'SQL'],
      listed_keywords: [],
      missed_keywords: ['Docker'],
      ai_summary: JSON.stringify(REPLY),
    });
    expect(deps.screening.markFailed).not.toHaveBeenCalled();
  });
});

describe('screenResume: a re-run while it ran', () => {
  it('reports stale, not done, when the row was queued again before the result was saved', async () => {
    const deps = setup(1, JSON.stringify(REPLY));
    deps.screening.saveDone.mockResolvedValueOnce(false);
    expect(await screenResume(deps, REQUEST)).toBe('stale');
    expect(deps.screening.saveDone).toHaveBeenCalledWith(SCREEN, expect.anything());
  });
});

describe('screenResume: retries', () => {
  it('tries once more after a reply that is not valid JSON', async () => {
    const deps = setup(1, 'Here is my analysis: strong candidate.', JSON.stringify(REPLY));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await screenResume(deps, REQUEST)).toBe('done');
    expect(deps.generate).toHaveBeenCalledTimes(2);
  });

  it('tries once more straight away after a call whose reply could not be used', async () => {
    const deps = setup(1, new Error('Gemini returned no text'), JSON.stringify(REPLY));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await screenResume(deps, REQUEST)).toBe('done');
    expect(deps.generate).toHaveBeenCalledTimes(2);
    expect(deps.sleep).not.toHaveBeenCalled();
  });

  it('marks the row failed after two bad replies, and stops there', async () => {
    const deps = setup(1, '{"strengths": "not a list"}', new Error('timeout'), '{}');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await screenResume(deps, REQUEST)).toBe('failed');
    expect(deps.generate).toHaveBeenCalledTimes(2);
    expect(deps.screening.markFailed).toHaveBeenCalledWith(SCREEN);
    expect(deps.screening.saveDone).not.toHaveBeenCalled();
  });

  it('does not ask Gemini again when storing a good reply fails', async () => {
    const deps = setup(1, JSON.stringify(REPLY), JSON.stringify(REPLY));
    deps.screening.saveDone.mockRejectedValueOnce(new Error('pool busy'));
    await expect(screenResume(deps, REQUEST)).rejects.toThrow('pool busy');
    expect(deps.generate).toHaveBeenCalledTimes(1);
  });

  it('logs no resume text when it fails', async () => {
    const deps = setup(1, 'not json', 'still not json');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await screenResume(deps, REQUEST);

    const logged = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n');
    expect(logged).toContain('class 101, job 7, resume 42');
    expect(logged).not.toContain('Acme Robotics');
    expect(logged).not.toContain('not json');
  });
});

describe('screenResume: backing off after a passing failure', () => {
  const unavailable = () => new GeminiHttpError(503);

  it('waits and tries again after a 503, a timeout or a dropped connection', async () => {
    for (const failure of [
      unavailable(),
      new DOMException('The operation timed out.', 'TimeoutError'),
      new TypeError('fetch failed'),
    ]) {
      const deps = setup(1, failure, JSON.stringify(REPLY));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(await screenResume(deps, REQUEST)).toBe('done');
      expect(deps.generate).toHaveBeenCalledTimes(2);
      expect(deps.sleep).toHaveBeenCalledTimes(1);
    }
  });

  it('doubles the wait each time, and gives up after MAX_CALLS calls', async () => {
    const deps = setup(1, ...Array.from({ length: MAX_CALLS + 1 }, unavailable));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await screenResume(deps, REQUEST)).toBe('failed');
    expect(deps.generate).toHaveBeenCalledTimes(MAX_CALLS);
    // Half of each ceiling, from the fixed jitter: BASE_MS, then doubled.
    expect(deps.sleep.mock.calls.map(([ms]) => ms)).toEqual([BASE_MS / 2, BASE_MS, BASE_MS * 2]);
    expect(deps.screening.markFailed).toHaveBeenCalledWith(SCREEN);
  });

  it('waits as long as Retry-After asks, up to MAX_RETRY_AFTER_MS', async () => {
    const deps = setup(
      1,
      new GeminiHttpError(429, 7_000),
      new GeminiHttpError(429, 3_600_000),
      JSON.stringify(REPLY)
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await screenResume(deps, REQUEST)).toBe('done');
    expect(deps.sleep.mock.calls.map(([ms]) => ms)).toEqual([7_000, MAX_RETRY_AFTER_MS]);
  });

  it('does not retry a 400 or a 403, which would fail the same way', async () => {
    for (const status of [400, 403]) {
      const deps = setup(1, new GeminiHttpError(status), JSON.stringify(REPLY));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(console, 'error').mockImplementation(() => {});

      expect(await screenResume(deps, REQUEST)).toBe('failed');
      expect(deps.generate).toHaveBeenCalledTimes(1);
      expect(deps.sleep).not.toHaveBeenCalled();
    }
  });

  it('counts unusable replies separately, so a 503 in between does not use up their retry', async () => {
    const deps = setup(1, 'not json', unavailable(), JSON.stringify(REPLY));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await screenResume(deps, REQUEST)).toBe('done');
    expect(deps.generate).toHaveBeenCalledTimes(3);
    expect(deps.sleep).toHaveBeenCalledTimes(1);
  });

  it('logs the status of each failed call, and never the resume', async () => {
    const deps = setup(1, unavailable(), JSON.stringify(REPLY));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await screenResume(deps, REQUEST);

    const logged = warn.mock.calls.flat().map(String).join('\n');
    expect(logged).toContain('Screener call 1 for class 101, job 7, resume 42 failed');
    expect(logged).toContain('Gemini answered HTTP 503');
    expect(logged).not.toContain('Acme Robotics');
  });
});

describe('parseScreenerReply', () => {
  it('accepts a reply with every field, and drops any other', () => {
    expect(parseScreenerReply(JSON.stringify(REPLY))).toEqual(REPLY);
    expect(parseScreenerReply(JSON.stringify({ ...REPLY, score: 90 }))).toEqual(REPLY);
    expect(parseScreenerReply(JSON.stringify({ ...REPLY, gaps: [] }))).toEqual({
      ...REPLY,
      gaps: [],
    });
  });

  it('rejects anything else', () => {
    for (const raw of [
      '',
      'not json',
      'null',
      '[]',
      '"text"',
      JSON.stringify({ ...REPLY, strengths: 'one string' }),
      JSON.stringify({ ...REPLY, gaps: [1, 2] }),
      JSON.stringify({ ...REPLY, gaps: ['  '] }),
      JSON.stringify({ ...REPLY, score_explanation: '' }),
      JSON.stringify({ strengths: REPLY.strengths, gaps: REPLY.gaps }),
    ]) {
      expect(parseScreenerReply(raw)).toBeNull();
    }
  });
});
