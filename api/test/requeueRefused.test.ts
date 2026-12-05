import { describe, expect, it, vi } from 'vitest';
import { requeueRefused } from '../src/config/screeningQueue';
import { fakeScreens } from './fakeScreens';

describe('requeueRefused at start', () => {
  it('does nothing while real resumes are still off', async () => {
    const fake = fakeScreens();
    await requeueRefused(fake.screens, false);
    expect(fake.requeueRefused).not.toHaveBeenCalled();
    expect(fake.wake).not.toHaveBeenCalled();
  });

  it('queues the refused screens again and wakes the worker once real resumes are allowed', async () => {
    const fake = fakeScreens();
    fake.requeueRefused.mockResolvedValue(12);
    await requeueRefused(fake.screens, true);
    expect(fake.requeueRefused).toHaveBeenCalledTimes(1);
    expect(fake.wake).toHaveBeenCalled();
  });

  it('does not wake the worker when nothing was refused', async () => {
    const fake = fakeScreens();
    await requeueRefused(fake.screens, true);
    expect(fake.wake).not.toHaveBeenCalled();
  });

  it('logs a failure and carries on, so the API still starts', async () => {
    const fake = fakeScreens();
    fake.requeueRefused.mockRejectedValue(new Error('pool busy'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(requeueRefused(fake.screens, true)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith(
      'Could not queue the refused screens again:',
      expect.any(Error)
    );
    error.mockRestore();
  });
});
