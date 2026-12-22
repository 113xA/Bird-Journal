import { isLockedError, retryWhileLocked } from './retryLocked';

const locked = new Error(
  "Failed to execute 'createSyncAccessHandle' on 'FileSystemFileHandle': Access Handles cannot be created if there is another open Access Handle or Writable stream associated with the same file.",
);
const noSleep = () => Promise.resolve();

describe('retryWhileLocked', () => {
  it('recognises the OPFS lock error only', () => {
    expect(isLockedError(locked)).toBe(true);
    expect(isLockedError(new Error('The object is in an invalid state.'))).toBe(true); // Safari
    expect(isLockedError(new Error('null function'))).toBe(false);
  });

  it('retries until the file is free', async () => {
    let calls = 0;
    const open = () => (++calls < 3 ? Promise.reject(locked) : Promise.resolve('db'));
    await expect(retryWhileLocked(open, { sleep: noSleep })).resolves.toBe('db');
    expect(calls).toBe(3);
  });

  it('gives up after the last try', async () => {
    let calls = 0;
    const open = () => {
      calls++;
      return Promise.reject(locked);
    };
    await expect(retryWhileLocked(open, { tries: 4, sleep: noSleep })).rejects.toBe(locked);
    expect(calls).toBe(4);
  });

  it('does not retry other errors', async () => {
    let calls = 0;
    const other = new Error('boom');
    const open = () => {
      calls++;
      return Promise.reject(other);
    };
    await expect(retryWhileLocked(open, { sleep: noSleep })).rejects.toBe(other);
    expect(calls).toBe(1);
  });
});
