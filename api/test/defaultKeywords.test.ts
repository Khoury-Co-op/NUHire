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
  it('sets each posting list only where it was never set, so an emptied one stays empty', async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const db = { job_descriptions: { updateMany } } as unknown as PrismaDb;

    await createScreeningRepository(db).fillDefaultKeywords(DEFAULT_JOB_DESCRIPTIONS);

    const [carbonite] = DEFAULT_JOB_DESCRIPTIONS;
    expect(updateMany).toHaveBeenCalledWith({
      where: { file_path: carbonite.file_path, keywords: { equals: Prisma.AnyNull } },
      data: { keywords: [...carbonite.keywords] },
    });
    expect(updateMany).toHaveBeenCalledTimes(DEFAULT_JOB_DESCRIPTIONS.length);
  });
});

describe('fillDefaultKeywords at start', () => {
  it('fills the keywords but queues no screens, so old classes do not spend the quota', async () => {
    const fake = fakeScreens(3);

    await fillDefaultKeywords(fake.screens, DEFAULT_JOB_DESCRIPTIONS);

    expect(fake.fillDefaultKeywords).toHaveBeenCalledWith(DEFAULT_JOB_DESCRIPTIONS);
    expect(fake.queueAssigned).not.toHaveBeenCalled();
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
