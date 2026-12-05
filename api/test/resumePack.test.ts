import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import type { PrismaDb } from '../src/config/database';
import type { ModeratorRepository } from '../src/repository/moderator.repository';
import { stripContactInfo } from '../src/config/contactInfo';
import { NORTH_AMERICAN_PHONE } from '../src/config/contactPatterns';
import { extractPdfText } from '../src/config/pdfText';
import { RESUME_PACK } from '../src/config/resumePack';
import { inUseMessage, ResumePackController } from '../src/controller/resumePack.controller';
import { requireClassModerator } from '../src/middleware/auth.middleware';
import type { PackLoad, PackResumeWithText } from '../src/models/ResumePack';
import type { User } from '../src/models/User';
import {
  createResumePackRepository,
  ResumePackRepository,
} from '../src/repository/resumePack.repository';
import { contactLeaks, NO_LEAKS } from './contactLeaks';
import { fakeScreens } from './fakeScreens';

describe('the sample resume pack', () => {
  const texts = new Map<string, string>();
  beforeAll(async () => {
    for (const resume of RESUME_PACK) {
      texts.set(resume.title, (await extractPdfText('Resume_pdfs', resume.file_path)) ?? '');
    }
  });

  it('holds 10 to 15 resumes, each with its own title, file and interview', () => {
    expect(RESUME_PACK.length).toBeGreaterThanOrEqual(10);
    expect(RESUME_PACK.length).toBeLessThanOrEqual(15);
    expect(new Set(RESUME_PACK.map((r) => r.title)).size).toBe(RESUME_PACK.length);
    expect(new Set(RESUME_PACK.map((r) => r.file_path)).size).toBe(RESUME_PACK.length);
    for (const resume of RESUME_PACK) expect(resume.interview).toMatch(/^https:\/\/www\.youtube/);
  });

  it("ships every PDF with readable text that names the pack's candidate", () => {
    for (const resume of RESUME_PACK) {
      const text = texts.get(resume.title) ?? '';
      expect(text, resume.file_path).toContain(`${resume.f_name} ${resume.l_name}`);
    }
  });

  it('is clearly fake: says so on the page, with only reserved emails and phone numbers', () => {
    for (const resume of RESUME_PACK) {
      const text = texts.get(resume.title) ?? '';
      expect(text, resume.file_path).toContain('Fictional resume made for NUHire practice');

      const emails = text.match(/[\w.+-]+@[\w.-]+\.\w+/g) ?? [];
      expect(emails.length, resume.file_path).toBeGreaterThan(0);
      for (const email of emails) expect(email).toMatch(/@example\.(com|org|net)$/);

      const phones = text.match(NORTH_AMERICAN_PHONE) ?? [];
      expect(phones.length, resume.file_path).toBeGreaterThan(0);
      for (const phone of phones) expect(phone.replace(/\D/g, '')).toMatch(/^1?\d{3}55501\d{2}$/);
    }
  });

  // Students click links on a resume, and a made-up handle on a real site is
  // one anyone can register.
  it('links only to reserved example domains', () => {
    for (const resume of RESUME_PACK) {
      const text = texts.get(resume.title) ?? '';
      expect(text, resume.file_path).not.toMatch(/https?:|www\./i);
      const hosts =
        text.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|dev|me|edu)\b/g) ?? [];
      for (const host of hosts)
        expect(host, resume.file_path).toMatch(/(?:^|\.)example\.(com|org|net)$/);
    }
  });

  it('leaves no contact details once stripped, like any resume sent to Gemini', () => {
    for (const resume of RESUME_PACK) {
      const names = [resume.f_name, resume.l_name];
      const stripped = stripContactInfo(texts.get(resume.title) ?? '', names).text;
      expect(contactLeaks(stripped, names), resume.file_path).toEqual(NO_LEAKS);
    }
  });
});

const LOADED: PackLoad = { added: RESUME_PACK.length, alreadyLoaded: 0, blocked: [], replaced: 10 };

describe('POST /resume_pdf/sample-pack', () => {
  const PROF: Partial<User> = { id: 1, email: 'prof@northeastern.edu', affiliation: 'admin' };
  let user: Partial<User> = PROF;
  let teaches = true;
  const load = vi.fn<ResumePackRepository['load']>();
  const preview = vi.fn<ResumePackRepository['preview']>();
  const readText = vi.fn<typeof extractPdfText>();
  const fake = fakeScreens();
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const moderators: ModeratorRepository = { teaches: async () => teaches };
    const controller = new ResumePackController({ load, preview }, fake.screens, readText);
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { isAuthenticated: () => true, user });
      next();
    });
    app.post('/sample-pack', requireClassModerator(moderators), controller.load);
    app.get('/sample-pack/:class_id', requireClassModerator(moderators), controller.preview);
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/sample-pack`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    user = PROF;
    teaches = true;
    load.mockReset().mockResolvedValue({ loaded: LOADED });
    preview.mockReset();
    readText.mockReset().mockImplementation(async (_table, filePath) => `text of ${filePath}`);
    fake.queueAssigned.mockClear();
    fake.wake.mockClear();
    vi.restoreAllMocks();
  });

  const post = async (body: unknown) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };

  it('swaps the whole pack into the class in one call, with each PDF’s text', async () => {
    expect(await post({ class_id: 101 })).toEqual({ status: 200, body: LOADED });
    expect(load).toHaveBeenCalledTimes(1);
    const [classId, resumes] = load.mock.calls[0];
    expect(classId).toBe(101);
    expect(resumes).toEqual(
      RESUME_PACK.map((resume) => ({ ...resume, extracted_text: `text of ${resume.file_path}` }))
    );
  });

  it("queues the class's screens once resumes are added", async () => {
    await post({ class_id: 101 });
    expect(fake.queueAssigned).toHaveBeenCalledWith(101, {});
    expect(fake.wake).toHaveBeenCalled();
  });

  it('adds and queues nothing when the class already has the pack', async () => {
    const already = { added: 0, alreadyLoaded: RESUME_PACK.length, blocked: [], replaced: 0 };
    load.mockResolvedValue({ loaded: already });
    expect((await post({ class_id: 101 })).body).toEqual(already);
    expect(fake.queueAssigned).not.toHaveBeenCalled();
  });

  it('answers 409, naming the work, when students have used the default resumes', async () => {
    load.mockResolvedValue({ inUse: { votes: 12, ratings: 0, offers: 1 } });
    expect(await post({ class_id: 101 })).toEqual({
      status: 409,
      body: {
        error:
          "Students have already worked on this class's default resumes (12 votes, 1 offer), " +
          'so they cannot be swapped for the sample resumes.',
      },
    });
    expect(fake.queueAssigned).not.toHaveBeenCalled();
  });

  it('previews the swap for a professor of the class, and nobody else', async () => {
    const plan = { replaces: ['sample1', 'sample2'], adds: RESUME_PACK.length, inUse: null };
    preview.mockResolvedValue(plan);
    const get = async () => {
      const res = await fetch(`${url}/101`);
      return { status: res.status, body: await res.json() };
    };

    expect(await get()).toEqual({ status: 200, body: plan });
    expect(preview).toHaveBeenCalledWith(101, RESUME_PACK);

    teaches = false;
    expect((await get()).status).toBe(403);
    teaches = true;
    user = { id: 9, email: 's@northeastern.edu', affiliation: 'student' };
    expect((await get()).status).toBe(403);
    expect(preview).toHaveBeenCalledTimes(1);
  });

  it('previews student work on the defaults as the same message the load refuses with', async () => {
    const work = { votes: 12, ratings: 0, offers: 1 };
    preview.mockResolvedValue({ replaces: ['sample1'], adds: RESUME_PACK.length, inUse: work });
    const res = await fetch(`${url}/101`);
    expect((await res.json()).inUse).toBe(inUseMessage(work));
  });

  it('refuses a professor who does not teach the class, and a student', async () => {
    teaches = false;
    expect((await post({ class_id: 101 })).status).toBe(403);
    teaches = true;
    user = { id: 9, email: 's@northeastern.edu', affiliation: 'student' };
    expect((await post({ class_id: 101 })).status).toBe(403);
    expect(load).not.toHaveBeenCalled();
  });

  it('answers 400 without a class', async () => {
    expect((await post({})).status).toBe(400);
    expect(load).not.toHaveBeenCalled();
  });

  it('stores nothing when a pack file is missing or unreadable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    readText.mockImplementation(async (_table, filePath) =>
      filePath.endsWith('sample-pack-4.pdf') ? null : 'text'
    );
    expect(await post({ class_id: 101 })).toEqual({
      status: 500,
      body: { error: 'The sample resume files are missing on the server' },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it('answers a fixed message when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    load.mockRejectedValue(new Error('ER_LOCK_WAIT_TIMEOUT: detail'));
    expect(await post({ class_id: 101 })).toEqual({
      status: 500,
      body: { error: 'Could not load the sample resumes' },
    });
  });
});

describe('resume pack repository', () => {
  const RESUMES: PackResumeWithText[] = RESUME_PACK.slice(0, 3).map((resume) => ({
    ...resume,
    extracted_text: `text of ${resume.title}`,
  }));

  const DEFAULTS = [
    { id: 1, title: 'sample1' },
    { id: 2, title: 'sample2' },
  ];
  const NO_WORK = { votes: 0, ratings: 0, offers: 0 };

  // `rows` are the class's resumes that share a title with the pack, as title
  // and file; `defaults` are its default resumes; `work` counts students' work
  // on them.
  function withClass(
    rows: { title: string; file_path: string }[],
    { defaults = [] as typeof DEFAULTS, work = NO_WORK } = {}
  ) {
    let nextId = 500;
    const tx = {
      resume_pdfs: {
        // The defaults are looked up by file, the pack's titles by title.
        findMany: vi.fn(async (args: { where: { file_path?: unknown } }) =>
          args.where.file_path ? defaults : rows
        ),
        create: vi.fn(async () => ({ id: nextId++ })),
        deleteMany: vi.fn(async () => ({ count: defaults.length })),
      },
      candidates: { create: vi.fn(async () => ({})) },
      resume: { count: vi.fn(async () => work.votes) },
      interviewPage: { count: vi.fn(async () => work.ratings) },
      offers: { count: vi.fn(async () => work.offers) },
    };
    const $transaction = vi.fn(async (run: (client: typeof tx) => Promise<unknown>) => run(tx));
    const db = { $transaction, ...tx } as unknown as PrismaDb;
    return { packs: createResumePackRepository(db), tx, $transaction };
  }

  const loaded = (load: Partial<PackLoad>) => ({
    loaded: { added: 0, alreadyLoaded: 0, blocked: [], replaced: 0, ...load },
  });

  it('adds each resume with its candidate, in one transaction', async () => {
    const { packs, tx, $transaction } = withClass([]);
    expect(await packs.load(101, RESUMES)).toEqual(loaded({ added: 3 }));
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(tx.resume_pdfs.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { class_id: 101, title: { in: RESUMES.map((r) => r.title) } },
        select: { title: true, file_path: true },
      })
    );
    expect(tx.resume_pdfs.create).toHaveBeenCalledWith({
      data: {
        title: RESUMES[0].title,
        file_path: RESUMES[0].file_path,
        class_id: 101,
        extracted_text: RESUMES[0].extracted_text,
      },
      select: { id: true },
    });
    expect(tx.candidates.create).toHaveBeenCalledWith({
      data: {
        resume_id: 500,
        f_name: RESUMES[0].f_name,
        l_name: RESUMES[0].l_name,
        interview: RESUMES[0].interview,
      },
    });
    expect(tx.candidates.create).toHaveBeenCalledTimes(3);
  });

  const addedTitles = (create: ReturnType<typeof withClass>['tx']['resume_pdfs']['create']) =>
    create.mock.calls.map(
      (call) => (call as unknown as [{ data: { title: string } }])[0].data.title
    );

  it('skips the pack resumes the class already has', async () => {
    const { packs, tx } = withClass([{ title: RESUMES[1].title, file_path: RESUMES[1].file_path }]);
    expect(await packs.load(101, RESUMES)).toEqual(loaded({ added: 2, alreadyLoaded: 1 }));
    expect(addedTitles(tx.resume_pdfs.create)).toEqual([RESUMES[0].title, RESUMES[2].title]);
  });

  it('reports a pack title held by a professor’s own resume as blocked, not loaded', async () => {
    const own = { title: RESUMES[2].title, file_path: 'uploads/resumes/3f9c-own-upload.pdf' };
    const { packs, tx } = withClass([own]);
    expect(await packs.load(101, RESUMES)).toEqual(
      loaded({ added: 2, blocked: [RESUMES[2].title] })
    );
    expect(addedTitles(tx.resume_pdfs.create)).toEqual([RESUMES[0].title, RESUMES[1].title]);
  });

  it('removes the default resumes still in the class, then adds the pack', async () => {
    const { packs, tx } = withClass([], { defaults: DEFAULTS });
    expect(await packs.load(101, RESUMES)).toEqual(loaded({ added: 3, replaced: 2 }));
    expect(tx.resume_pdfs.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          class_id: 101,
          file_path: {
            in: Array.from({ length: 10 }, (_, i) => `uploads/resumes/sample${i + 1}.pdf`),
          },
        },
      })
    );
    expect(tx.resume_pdfs.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [1, 2] } } });
    // Student work is looked for on exactly the defaults, in this class.
    expect(tx.resume.count).toHaveBeenCalledWith({
      where: { class: 101, resume_number: { in: [1, 2] } },
    });
    expect(tx.interviewPage.count).toHaveBeenCalledWith({
      where: { class: 101, candidate_id: { in: [1, 2] } },
    });
    expect(tx.offers.count).toHaveBeenCalledWith({
      where: { class_id: 101, candidate_id: { in: [1, 2] } },
    });
  });

  it('changes nothing once students have voted on, rated or made an offer to a default', async () => {
    for (const work of [
      { ...NO_WORK, votes: 3 },
      { ...NO_WORK, ratings: 1 },
      { ...NO_WORK, offers: 1 },
    ]) {
      const { packs, tx } = withClass([], { defaults: DEFAULTS, work });
      expect(await packs.load(101, RESUMES)).toEqual({ inUse: work });
      expect(tx.resume_pdfs.deleteMany).not.toHaveBeenCalled();
      expect(tx.resume_pdfs.create).not.toHaveBeenCalled();
    }
  });

  it('looks for no student work, and deletes nothing, in a class without defaults', async () => {
    const { packs, tx } = withClass([]);
    await packs.load(101, RESUMES);
    expect(tx.resume.count).not.toHaveBeenCalled();
    expect(tx.resume_pdfs.deleteMany).not.toHaveBeenCalled();
  });

  it('previews which defaults a load would replace, what it would add, and what stops it', async () => {
    const held = [{ title: RESUMES[0].title, file_path: RESUMES[0].file_path }];
    expect(await withClass(held, { defaults: DEFAULTS }).packs.preview(101, RESUMES)).toEqual({
      replaces: ['sample1', 'sample2'],
      adds: 2,
      inUse: null,
    });
    const work = { votes: 4, ratings: 2, offers: 0 };
    expect(
      (await withClass([], { defaults: DEFAULTS, work }).packs.preview(101, RESUMES)).inUse
    ).toEqual(work);
  });
});

describe('inUseMessage', () => {
  it('names only the kinds of work there is, in the singular where it is one', () => {
    expect(inUseMessage({ votes: 1, ratings: 2, offers: 0 })).toContain(
      '(1 vote, 2 interview ratings)'
    );
    expect(inUseMessage({ votes: 0, ratings: 0, offers: 3 })).toContain('(3 offers)');
  });
});
