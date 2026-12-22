import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';

import { saveNow } from './autoSave';
import { DrivePrompt } from './DrivePrompt';
import { signInToDrive } from './googleAuth';

let mockAsked: { key: string }[] = [];
let mockLinked = false;
const mockSaved = jest.fn();
const mockDb = {
  select: () => ({ from: () => ({ where: async () => mockAsked }) }),
  insert: () => ({
    values: (v: unknown) => ({
      onConflictDoNothing: async () => {
        mockSaved(v);
      },
    }),
  }),
};
jest.mock('@/db/DataProvider', () => ({ useJournal: () => mockDb }));
jest.mock('./repo', () => ({ DEVICE_KEYS: { asked: 'drive.asked' } }));
jest.mock('./autoSave', () => ({ saveNow: jest.fn(async () => undefined) }));
jest.mock('./googleAuth', () => ({
  driveConfigured: true,
  driveLinked: () => mockLinked,
  signInToDrive: jest.fn(async () => true),
}));

const CONNECT = /Connect Google Drive|Connecter Google Drive/;
const LATER = /Not now|Plus tard/;

beforeEach(() => {
  jest.clearAllMocks();
  mockAsked = [];
  mockLinked = false;
});

it('asks once, and remembers "not now"', async () => {
  await render(<DrivePrompt />);
  await fireEvent.press(await screen.findByText(LATER));
  expect(screen.queryByText(CONNECT)).toBeNull();
  expect(mockSaved).toHaveBeenCalledWith({ key: 'drive.asked', value: '1' });
});

it.each([
  ['already asked', () => (mockAsked = [{ key: 'drive.asked' }])],
  ['already connected', () => (mockLinked = true)],
])('stays away when %s', async (_, given) => {
  given();
  await render(<DrivePrompt />);
  await waitFor(() => expect(screen.queryByText(CONNECT)).toBeNull());
});

it('notes the answer before it leaves for Google, then saves', async () => {
  jest.mocked(signInToDrive).mockImplementation(async () => {
    expect(mockSaved).toHaveBeenCalled();
    return true;
  });
  await render(<DrivePrompt />);
  await fireEvent.press(await screen.findByText(CONNECT));
  await waitFor(() => expect(saveNow).toHaveBeenCalledWith(mockDb));
  expect(screen.queryByText(CONNECT)).toBeNull();
});

it('stays open and says so when signing in fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.mocked(signInToDrive).mockRejectedValue(new Error('DEVELOPER_ERROR'));
  await render(<DrivePrompt />);
  await fireEvent.press(await screen.findByText(CONNECT));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(saveNow).not.toHaveBeenCalled();
});
