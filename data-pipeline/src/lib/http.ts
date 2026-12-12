import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PIPELINE_ROOT } from './db.ts';

const CACHE_DIR = join(PIPELINE_ROOT, 'cache', 'http');
// Wikimedia and others require a descriptive User-Agent. No personal data.
const USER_AGENT = 'BirdJournalDataPipeline/0.1 (personal bird life-list app; offline build)';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface FetchOptions {
  headers?: Record<string, string>;
  /** Minimum delay before a network request, to respect rate limits. */
  delayMs?: number;
  retries?: number;
}

/** GET with an on-disk cache keyed by URL. Cached responses are reused forever. */
export async function cachedFetch(url: string, opts: FetchOptions = {}): Promise<Buffer> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, createHash('sha256').update(url).digest('hex'));
  if (existsSync(file)) return readFileSync(file);

  const retries = opts.retries ?? 4;
  for (let attempt = 0; ; attempt++) {
    if (opts.delayMs) await sleep(opts.delayMs);
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...opts.headers } });
    if (res.ok) {
      const body = Buffer.from(await res.arrayBuffer());
      writeFileSync(file, body);
      return body;
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries) {
      throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
    }
    await sleep(1000 * 2 ** attempt);
  }
}

export async function cachedJson<T>(url: string, opts?: FetchOptions): Promise<T> {
  return JSON.parse((await cachedFetch(url, opts)).toString('utf8')) as T;
}
