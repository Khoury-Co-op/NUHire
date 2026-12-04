// src/config/geminiRetry.ts
//
// When a failed Gemini call is worth trying again, and how long to wait first.
// The screener's retry loop (askUntilValid in screener.ts) uses it.
//
// A failure is one of three kinds:
//
// - transient: Gemini or the network had a moment. 408, 429 and 5xx answers,
//   a call that timed out, and a connection that dropped. Tried again after a
//   backoff, up to MAX_CALLS calls in all.
// - unusable: Gemini answered, but not with a reply the screen can use, or the
//   interaction did not complete. Tried once more straight away, as a fresh
//   sample is likely to be fine.
// - permanent: any other 4xx, such as a bad key or a malformed request. It
//   would fail the same way again, so it is not retried.
//
// The backoff is exponential with full jitter: a random wait from zero up to
// BASE_MS doubled for each retry, capped at CAP_MS. The jitter spreads out a
// burst of retries rather than sending them back at the same moment. When
// Gemini says how long to wait, with Retry-After, that is used instead, up to
// MAX_RETRY_AFTER_MS, so one header cannot hold the queue for an hour.

import { GeminiHttpError } from './gemini';

/** Every call for one screen, the first included. */
export const MAX_CALLS = 4;
/** Calls that came back unusable before the screen gives up. */
export const MAX_UNUSABLE = 2;
export const BASE_MS = 2_000;
export const CAP_MS = 20_000;
export const MAX_RETRY_AFTER_MS = 60_000;

const TRANSIENT_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export type FailureKind = 'transient' | 'unusable' | 'permanent';

/**
 * What kind of failure `err` is. Undefined stands for a reply that was not a
 * ScreenerReply, which is unusable.
 */
export function classifyFailure(err: unknown): FailureKind {
  if (err instanceof GeminiHttpError) {
    if (TRANSIENT_STATUSES.has(err.status)) return 'transient';
    return err.status >= 400 && err.status < 500 ? 'permanent' : 'transient';
  }
  // AbortSignal.timeout rejects fetch with a TimeoutError, and a connection
  // that fails or drops rejects it with a TypeError.
  if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
    return 'transient';
  }
  if (err instanceof TypeError) return 'transient';
  return 'unusable';
}

/**
 * How long to wait before retry number `retry` (1 for the first retry) after a
 * transient failure. `random` returns a number in [0, 1), as Math.random does.
 */
export function backoffMs(
  retry: number,
  retryAfterMs: number | null,
  random: () => number = Math.random
): number {
  if (retryAfterMs !== null) return Math.min(retryAfterMs, MAX_RETRY_AFTER_MS);
  const ceiling = Math.min(CAP_MS, BASE_MS * 2 ** (retry - 1));
  return Math.floor(random() * ceiling);
}

/**
 * A Retry-After header as milliseconds from `now`: either a number of seconds
 * or an HTTP date. Null when there is no header, or it is neither.
 */
export function parseRetryAfter(header: string | null, now: number): number | null {
  if (header === null) return null;
  const value = header.trim();
  if (/^\d+$/.test(value)) return Number(value) * 1_000;
  // An HTTP date always has a day or month name. Date.parse also accepts
  // strings such as "1.5", which are not one.
  if (!/[a-z]/i.test(value)) return null;
  const at = Date.parse(value);
  if (Number.isNaN(at)) return null;
  return Math.max(0, at - now);
}
