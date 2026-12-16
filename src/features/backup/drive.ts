/**
 * Google Drive REST calls for the backup, in the app's private appDataFolder
 * (scope drive.appdata: the app sees only its own files, the user's Drive stays private).
 * Token acquisition lives elsewhere; these calls only need an access token.
 */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const BACKUP_NAME = 'bird-journal-backup.zip';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveFile {
  id: string;
  modifiedTime: string;
  size?: string;
}

export class DriveError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DriveError';
  }
}

type Fetch = typeof fetch;

async function check(res: Response): Promise<Response> {
  if (!res.ok) throw new DriveError(res.status, `Drive ${res.status}`);
  return res;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** The newest backup file in appDataFolder, or null. */
export async function findBackup(token: string, f: Fetch = fetch): Promise<DriveFile | null> {
  const q = encodeURIComponent(`name = '${BACKUP_NAME}' and trashed = false`);
  const url = `${API}?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id,modifiedTime,size)`;
  const res = await check(await f(url, { headers: auth(token) }));
  const body = (await res.json()) as { files?: DriveFile[] };
  return body.files?.[0] ?? null;
}

/** Creates the backup file, or replaces its content when `existingId` is given. */
export async function uploadBackup(
  token: string,
  bytes: Uint8Array,
  existingId: string | null,
  f: Fetch = fetch,
): Promise<DriveFile> {
  const fields = 'fields=id,modifiedTime,size';
  const data = bytes as Uint8Array<ArrayBuffer>;
  if (existingId) {
    const res = await f(`${UPLOAD}/${existingId}?uploadType=media&${fields}`, {
      method: 'PATCH',
      headers: { ...auth(token), 'Content-Type': 'application/zip' },
      body: data,
    });
    return (await (await check(res)).json()) as DriveFile;
  }
  const boundary = 'bird-journal-boundary';
  const meta = JSON.stringify({ name: BACKUP_NAME, parents: ['appDataFolder'] });
  const enc = new TextEncoder();
  const head = enc.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${boundary}\r\nContent-Type: application/zip\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + data.length + tail.length);
  body.set(head, 0);
  body.set(data, head.length);
  body.set(tail, head.length + data.length);
  const res = await f(`${UPLOAD}?uploadType=multipart&${fields}`, {
    method: 'POST',
    headers: { ...auth(token), 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return (await (await check(res)).json()) as DriveFile;
}

export async function downloadBackup(
  token: string,
  id: string,
  f: Fetch = fetch,
): Promise<Uint8Array> {
  const res = await check(await f(`${API}/${id}?alt=media`, { headers: auth(token) }));
  return new Uint8Array(await res.arrayBuffer());
}
