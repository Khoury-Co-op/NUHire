import { describe, expect, it } from 'vitest';
import { GeminiHttpError } from '../src/config/gemini';
import {
  BASE_MS,
  backoffMs,
  CAP_MS,
  classifyFailure,
  MAX_RETRY_AFTER_MS,
  parseRetryAfter,
} from '../src/config/geminiRetry';

describe('classifyFailure', () => {
  it('retries what a moment later could fix: 408, 429 and 5xx', () => {
    for (const status of [408, 429, 500, 502, 503, 504, 599]) {
      expect(classifyFailure(new GeminiHttpError(status))).toBe('transient');
    }
  });

  it('does not retry any other 4xx, which would fail the same way', () => {
    for (const status of [400, 401, 403, 404, 413, 422]) {
      expect(classifyFailure(new GeminiHttpError(status))).toBe('permanent');
    }
  });

  it('retries a call that timed out or whose connection failed', () => {
    expect(classifyFailure(new DOMException('timed out', 'TimeoutError'))).toBe('transient');
    expect(classifyFailure(new DOMException('aborted', 'AbortError'))).toBe('transient');
    expect(classifyFailure(new TypeError('fetch failed'))).toBe('transient');
  });

  it('calls everything else unusable: a bad reply, or an interaction that did not finish', () => {
    expect(classifyFailure(undefined)).toBe('unusable');
    expect(classifyFailure(new Error('Gemini interaction ended failed'))).toBe('unusable');
    expect(classifyFailure(new SyntaxError('Unexpected token'))).toBe('unusable');
  });
});

describe('backoffMs', () => {
  it('doubles the ceiling for each retry, from BASE_MS, up to CAP_MS', () => {
    const top = () => 0.999_999;
    expect(backoffMs(1, null, top)).toBe(BASE_MS - 1);
    expect(backoffMs(2, null, top)).toBe(2 * BASE_MS - 1);
    expect(backoffMs(3, null, top)).toBe(4 * BASE_MS - 1);
    expect(backoffMs(10, null, top)).toBe(CAP_MS - 1);
  });

  it('waits a random share of the ceiling, so retries in a burst spread out', () => {
    expect(backoffMs(2, null, () => 0)).toBe(0);
    expect(backoffMs(2, null, () => 0.5)).toBe(BASE_MS);
    expect(backoffMs(2, null, () => 0.25)).toBe(BASE_MS / 2);
  });

  it("uses Gemini's Retry-After when it sent one, up to MAX_RETRY_AFTER_MS", () => {
    expect(backoffMs(1, 7_000, () => 0)).toBe(7_000);
    expect(backoffMs(1, 0, () => 0.5)).toBe(0);
    expect(backoffMs(1, 60 * 60_000, () => 0)).toBe(MAX_RETRY_AFTER_MS);
  });
});

describe('parseRetryAfter', () => {
  const NOW = Date.parse('2026-12-02T16:00:00Z');

  it('reads a number of seconds', () => {
    expect(parseRetryAfter('30', NOW)).toBe(30_000);
    expect(parseRetryAfter(' 0 ', NOW)).toBe(0);
  });

  it('reads an HTTP date as the time left until it', () => {
    expect(parseRetryAfter('Wed, 02 Dec 2026 16:00:45 GMT', NOW)).toBe(45_000);
    expect(parseRetryAfter('Wed, 02 Dec 2026 15:59:00 GMT', NOW)).toBe(0);
  });

  it('ignores a missing or malformed header', () => {
    for (const header of [null, '', 'soon', '1.5', '-3', '30s']) {
      expect(parseRetryAfter(header, NOW)).toBeNull();
    }
  });
});
