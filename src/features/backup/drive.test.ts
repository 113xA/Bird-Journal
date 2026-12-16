import { BACKUP_NAME, DriveError, downloadBackup, findBackup, uploadBackup } from './drive';

type Call = { url: string; init?: RequestInit };

function fakeFetch(responses: Response[]) {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const r = responses.shift();
    if (!r) throw new Error('unexpected fetch');
    return r;
  }) as unknown as typeof fetch;
  return { f, calls };
}

const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });

describe('drive', () => {
  it('finds the backup in appDataFolder', async () => {
    const { f, calls } = fakeFetch([json({ files: [{ id: 'f1', modifiedTime: 't' }] })]);
    expect(await findBackup('tok', f)).toEqual({ id: 'f1', modifiedTime: 't' });
    expect(calls[0]?.url).toContain('spaces=appDataFolder');
    expect(decodeURIComponent(calls[0]?.url ?? '')).toContain(`name = '${BACKUP_NAME}'`);
    expect((calls[0]?.init?.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('returns null when there is no backup', async () => {
    const { f } = fakeFetch([json({ files: [] })]);
    expect(await findBackup('tok', f)).toBeNull();
  });

  it('creates with a multipart body in appDataFolder', async () => {
    const { f, calls } = fakeFetch([json({ id: 'new', modifiedTime: 't' })]);
    await uploadBackup('tok', new Uint8Array([1, 2, 3]), null, f);
    const call = calls[0];
    expect(call?.init?.method).toBe('POST');
    expect(call?.url).toContain('uploadType=multipart');
    const text = new TextDecoder().decode(call?.init?.body as Uint8Array);
    expect(text).toContain('"parents":["appDataFolder"]');
    expect(text).toContain(BACKUP_NAME);
  });

  it('replaces the content of an existing file', async () => {
    const { f, calls } = fakeFetch([json({ id: 'f1', modifiedTime: 't2' })]);
    await uploadBackup('tok', new Uint8Array([9]), 'f1', f);
    expect(calls[0]?.init?.method).toBe('PATCH');
    expect(calls[0]?.url).toContain('/files/f1?uploadType=media');
  });

  it('downloads bytes and reports HTTP errors', async () => {
    const { f } = fakeFetch([new Response(new Uint8Array([7, 8])), json({}, 401)]);
    expect(Array.from(await downloadBackup('tok', 'f1', f))).toEqual([7, 8]);
    await expect(findBackup('tok', f)).rejects.toEqual(new DriveError(401, 'Drive 401'));
  });
});
