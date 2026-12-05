import { vi } from 'vitest';
import { Screens } from '../src/config/screeningQueue';
import { ScreeningRepository } from '../src/repository/screening.repository';

/** A screening repository and queue that record what they were asked to do. */
export function fakeScreens(queued = 1) {
  const queueAssigned = vi.fn<ScreeningRepository['queueAssigned']>(async () => queued);
  const replaceJobKeywords = vi.fn<ScreeningRepository['replaceJobKeywords']>();
  const fillDefaultKeywords = vi.fn<ScreeningRepository['fillDefaultKeywords']>(async () => {});
  const requeueRefused = vi.fn<ScreeningRepository['requeueRefused']>(async () => 0);
  const classScreening = vi.fn<ScreeningRepository['classScreening']>();
  const retryFailed = vi.fn<ScreeningRepository['retryFailed']>();
  const listForJob = vi.fn<ScreeningRepository['listForJob']>();
  const assignedJobId = vi.fn<ScreeningRepository['assignedJobId']>();
  const findOne = vi.fn<ScreeningRepository['findOne']>();
  const finishedOwnReview = vi.fn<ScreeningRepository['finishedOwnReview']>();
  const wake = vi.fn();
  const screening = {
    queueAssigned,
    replaceJobKeywords,
    fillDefaultKeywords,
    requeueRefused,
    classScreening,
    retryFailed,
    listForJob,
    assignedJobId,
    findOne,
    finishedOwnReview,
  } as unknown as ScreeningRepository;
  const screens: Screens = { screening, queue: { wake } };
  return {
    screens,
    queueAssigned,
    replaceJobKeywords,
    fillDefaultKeywords,
    requeueRefused,
    classScreening,
    retryFailed,
    listForJob,
    assignedJobId,
    findOne,
    finishedOwnReview,
    wake,
  };
}
