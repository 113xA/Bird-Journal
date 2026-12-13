import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PIPELINE_ROOT } from './db.ts';

const CACHE_DIR = join(PIPELINE_ROOT, 'cache', 'http');
const ENV_FILE = join(PIPELINE_ROOT, '.env');
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
// Wikimedia requires contact info in the User-Agent (else 10 req/min). Set CONTACT_EMAIL in
// data-pipeline/.env (gitignored); it is sent only as this header.
const CONTACT = process.env.CONTACT_EMAIL ? `; ${process.env.CONTACT_EMAIL}` : '';
const USER_AGENT = `BirdJournalDataPipeline/0.1 (personal non-commercial bird life-list app${CONTACT})`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface FetchOptions {
  headers?: Record<string, string>;
  /** Minimum delay before a network request, to respect rate limits. */
  delayMs?: number;
  retries?: number;
  /** Throws if the body is unusable (e.g. truncated); the response is then retried, not cached. */
  validate?: (body: Buffer) => void;
}

/** GET with an on-disk cache keyed by URL. Cached responses are reused forever. */
export async function cachedFetch(url: string, opts: FetchOptions = {}): Promise<Buffer> {
  mkdirSync(CACHE_DIR, { recursive: true });
  // API keys never reach cache file names or error messages.
  const safeUrl = url.replace(/([?&]key=)[^&]+/, '$1***');
  const file = join(CACHE_DIR, createHash('sha256').update(safeUrl).digest('hex'));
  if (existsSync(file)) return readFileSync(file);

  const retries = opts.retries ?? 4;
  for (let attempt = 0; ; attempt++) {
    if (opts.delayMs) await sleep(opts.delayMs);
    let res: Response | undefined;
    let problem: string;
    try {
      res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...opts.headers } });
      problem = `${res.status} ${res.statusText}`;
      if (res.ok) {
        const body = Buffer.from(await res.arrayBuffer());
        opts.validate?.(body);
        // Write then rename, so an interrupted run never leaves a truncated cache entry.
        writeFileSync(`${file}.tmp`, body);
        renameSync(`${file}.tmp`, file);
        return body;
      }
    } catch (error) {
      problem = `${res?.ok ? 'invalid body' : 'network error'}: ${error instanceof Error ? error.message : String(error)}`;
    }
    const retryable = res && !res.ok ? res.status === 429 || res.status >= 500 : true;
    if (!retryable || attempt >= retries)
      throw new Error(`GET ${safeUrl.slice(0, 200)} failed: ${problem}`);
    const retryAfter = Number(res?.headers.get('retry-after'));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
  }
}

export async function cachedJson<T>(url: string, opts?: FetchOptions): Promise<T> {
  const body = await cachedFetch(url, { ...opts, validate: (b) => JSON.parse(b.toString('utf8')) });
  return JSON.parse(body.toString('utf8')) as T;
}
