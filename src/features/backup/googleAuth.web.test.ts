import { DRIVE_SCOPE } from './drive';
import {
  completeSignIn,
  driveLinked,
  driveToken,
  renewedFrom,
  unlinkDrive,
} from './googleAuth.web';

const store = new Map<string, string>();
const storage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
Object.assign(globalThis, { sessionStorage: storage, localStorage: storage });

const hash = (p: Record<string, string>) => `#${new URLSearchParams(p)}`;

describe('completeSignIn', () => {
  beforeEach(() => store.clear());

  it('stores the token when the state matches', async () => {
    store.set('bj-oauth-state', 's1');
    const ok = completeSignIn(
      hash({ access_token: 'tok', state: 's1', expires_in: '3600', scope: DRIVE_SCOPE }),
      1_000,
    );
    expect(ok).toBe(true);
    expect(await driveToken(2_000)).toBe('tok');
    expect(await driveToken(1_000 + 3_600_000)).toBeNull();
  });

  it('rejects a forged state, a missing token or a missing scope', () => {
    store.set('bj-oauth-state', 's1');
    expect(completeSignIn(hash({ access_token: 't', state: 'x', scope: DRIVE_SCOPE }))).toBe(false);
    store.set('bj-oauth-state', 's1');
    expect(completeSignIn(hash({ state: 's1', scope: DRIVE_SCOPE }))).toBe(false);
    store.set('bj-oauth-state', 's1');
    expect(completeSignIn(hash({ access_token: 't', state: 's1', scope: 'email' }))).toBe(false);
    expect(completeSignIn(hash({ error: 'access_denied' }))).toBe(false);
  });

  it('stays connected until the user stops it', () => {
    expect(driveLinked()).toBe(false);
    store.set('bj-oauth-state', 's1');
    completeSignIn(hash({ access_token: 't', state: 's1', scope: DRIVE_SCOPE }));
    expect(driveLinked()).toBe(true);
    unlinkDrive();
    expect(driveLinked()).toBe(false);
  });

  it('asks for a sign-in when a silent renewal is refused', () => {
    store.set('bj-drive', JSON.stringify({ email: 'a@example.com', lost: false }));
    store.set('bj-oauth-state', 's1');
    store.set('bj-oauth-back', '/journal');
    expect(completeSignIn(hash({ error: 'interaction_required', state: 's1' }))).toBe(false);
    expect(JSON.parse(store.get('bj-drive') ?? '')).toEqual({ email: 'a@example.com', lost: true });
    expect(renewedFrom()).toBe('/journal');
    expect(renewedFrom()).toBeNull();
  });
});
