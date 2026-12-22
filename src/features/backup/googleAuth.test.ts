import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { DRIVE_SCOPE } from './drive';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    hasPreviousSignIn: jest.fn(() => true),
    signIn: jest.fn(),
    signOut: jest.fn(async () => null),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn(async () => null),
  },
}));
const google = jest.mocked(GoogleSignin);
const signedIn = (scopes: string[]) =>
  ({ type: 'success', data: { scopes } }) as Awaited<ReturnType<typeof GoogleSignin.signIn>>;
const tokens = (accessToken: string) => ({ accessToken, idToken: '' });

let auth: typeof import('./googleAuth');
beforeEach(() => {
  jest.clearAllMocks();
  google.getTokens.mockReset();
  jest.isolateModules(() => {
    auth = jest.requireActual('./googleAuth');
  });
});

it('drops the token the phone kept, then uses the new one for 50 minutes', async () => {
  google.getTokens.mockResolvedValueOnce(tokens('old')).mockResolvedValueOnce(tokens('new'));
  expect(await Promise.all([auth.driveToken(), auth.driveToken()])).toEqual(['new', 'new']);
  expect(google.clearCachedAccessToken).toHaveBeenCalledWith('old');
  expect(await auth.driveToken()).toBe('new');
  expect(google.getTokens).toHaveBeenCalledTimes(2);
  google.getTokens.mockResolvedValue(tokens('later'));
  expect(await auth.driveToken(Date.now() + 51 * 60_000)).toBe('later');
});

it('rejects without a connection, so that the save is tried again', async () => {
  google.getTokens.mockRejectedValue(new Error('NetworkError'));
  await expect(auth.driveToken()).rejects.toThrow('NetworkError');
  expect(auth.driveLost()).toBe(false);
});

it('stops asking once the user refused, until they connect again', async () => {
  google.getTokens.mockRejectedValueOnce(
    new Error('Failed authentication recovery attempt, probably user-rejected.'),
  );
  expect(await auth.driveToken()).toBeNull();
  expect(auth.driveLost()).toBe(true);
  expect(await auth.driveToken()).toBeNull();
  expect(google.getTokens).toHaveBeenCalledTimes(1);
  google.signIn.mockResolvedValue(signedIn([DRIVE_SCOPE]));
  expect(await auth.signInToDrive()).toBe(true);
  expect(auth.driveLost()).toBe(false);
});

it('does not count as connected without access to the app folder', async () => {
  google.signIn.mockResolvedValue(signedIn(['email']));
  await expect(auth.signInToDrive()).rejects.toThrow('not given');
  expect(google.signOut).toHaveBeenCalled();
});
