import { describe, expect, it, vi } from 'vitest';
import type { PrismaDb } from '../src/config/database';
import { DEFAULT_JOB_DESCRIPTIONS } from '../src/config/defaultJobs';
import { matchKeywords } from '../src/config/keywordMatch';
import { fillDefaultKeywords } from '../src/config/screeningQueue';
import { MAX_KEYWORD_LENGTH, MAX_KEYWORDS } from '../src/controller/screening.controller';
import { Prisma } from '../src/generated/prisma/client';
import { createScreeningRepository } from '../src/repository/screening.repository';
import { fakeScreens } from './fakeScreens';

describe('the default job postings', () => {
  it('are the five postings, each with its own title and file', () => {
    expect(DEFAULT_JOB_DESCRIPTIONS.map((job) => job.title)).toEqual([
      'Carbonite',
      'Cygilant',
      'Motionlogic',
      'Source One',
      'Two Six Labs',
    ]);
    expect(new Set(DEFAULT_JOB_DESCRIPTIONS.map((job) => job.file_path)).size).toBe(5);
  });

  it('each have a keyword list the keywords endpoint would accept', () => {
    for (const { title, keywords } of DEFAULT_JOB_DESCRIPTIONS) {
      expect(keywords.length, title).toBeGreaterThan(0);
      expect(keywords.length, title).toBeLessThanOrEqual(MAX_KEYWORDS);
      for (const keyword of keywords) {
        expect(keyword.trim(), title).toBe(keyword);
        expect(keyword.length, title).toBeGreaterThan(0);
        expect(keyword.length, title).toBeLessThanOrEqual(MAX_KEYWORD_LENGTH);
      }
    }
  });

  it('list no keyword twice, as the matcher counts it, so none is worth double', () => {
    for (const { title, keywords } of DEFAULT_JOB_DESCRIPTIONS) {
      const everyKeyword = keywords.join(' ');
      const match = matchKeywords(everyKeyword, keywords);
      expect(match.matched_keywords, title).toEqual([...keywords]);
    }
  });
});

describe('screening repository: fillDefaultKeywords', () => {
  function withJobs(unsetByFile: Record<string, number[]>) {
    const findMany = vi.fn(async (args: { where: { file_path: string } }) =>
      (unsetByFile[args.where.file_path] ?? []).map((class_id) => ({ class_id }))
    );
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const db = { job_descriptions: { findMany, updateMany } } as unknown as PrismaDb;
    return { screening: createScreeningRepository(db), findMany, updateMany };
  }

  const [carbonite, cygilant] = DEFAULT_JOB_DESCRIPTIONS;

  it('sets the list only where a posting never had one, and returns those classes once each', async () => {
    const { screening, findMany, updateMany } = withJobs({
      [carbonite.file_path]: [1, 42],
      [cygilant.file_path]: [42],
    });

    expect((await screening.fillDefaultKeywords(DEFAULT_JOB_DESCRIPTIONS)).sort()).toEqual([1, 42]);
    const unset = { file_path: carbonite.file_path, keywords: { equals: Prisma.AnyNull } };
    expect(findMany).toHaveBeenCalledWith({ where: unset, select: { class_id: true } });
    // The update repeats the filter, so a list saved in between is not overwritten.
    expect(updateMany).toHaveBeenCalledWith({
      where: unset,
      data: { keywords: [...carbonite.keywords] },
    });
    expect(updateMany).toHaveBeenCalledTimes(2);
  });

  it('writes nothing when every posting already has a list, an empty one included', async () => {
    const { screening, updateMany } = withJobs({});
    expect(await screening.fillDefaultKeywords(DEFAULT_JOB_DESCRIPTIONS)).toEqual([]);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('fillDefaultKeywords at start', () => {
  it('queues the screens of each class whose postings got their keywords', async () => {
    const fake = fakeScreens(3);
    fake.fillDefaultKeywords.mockResolvedValue([1, 42]);

    await fillDefaultKeywords(fake.screens, DEFAULT_JOB_DESCRIPTIONS);

    expect(fake.fillDefaultKeywords).toHaveBeenCalledWith(DEFAULT_JOB_DESCRIPTIONS);
    expect(fake.queueAssigned.mock.calls).toEqual([
      [1, {}],
      [42, {}],
    ]);
    expect(fake.wake).toHaveBeenCalled();
  });

  it('logs a failure and carries on, so the API still starts', async () => {
    const fake = fakeScreens();
    fake.fillDefaultKeywords.mockRejectedValue(new Error('pool busy'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(fillDefaultKeywords(fake.screens, DEFAULT_JOB_DESCRIPTIONS)).resolves.toBe(
      undefined
    );
    expect(fake.queueAssigned).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      'Could not give the default job postings their keywords:',
      expect.any(Error)
    );
    error.mockRestore();
  });
});
