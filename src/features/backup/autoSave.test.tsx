import { act, render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { useAutoSave } from './autoSave';
import { syncWithDrive } from './sync';

const mockSelect = jest.fn(() => ({ from: () => ({ where: async () => [] }) }));
const mockInsert = jest.fn(() => ({
  values: () => ({ onConflictDoUpdate: async () => undefined }),
}));
const mockDb = { select: mockSelect, insert: mockInsert };
let mockReleased = false;
let mockChange: (e: { tableName: string }) => void = () => undefined;

jest.mock('@/db/DataProvider', () => ({ useJournal: () => mockDb }));
jest.mock('@/web/oneTab', () => ({ journalReleased: () => mockReleased }));
jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: (f: typeof mockChange) => {
    mockChange = f;
    return { remove: () => undefined };
  },
}));
jest.mock('./repo', () => ({ DEVICE_KEYS: { seen: 'drive.seen', dirty: 'drive.dirty' } }));
jest.mock('./sync', () => ({
  syncWithDrive: jest.fn(async () => ({
    file: { id: 'f', modifiedTime: 'r1' },
    uploaded: true,
    arrived: 0,
  })),
}));
jest.mock('./googleAuth', () => ({
  driveConfigured: true,
  driveLinked: () => true,
  driveLost: () => false,
  driveToken: async () => 'token',
  rememberAccount: async () => undefined,
  renewDrive: async () => undefined,
  signOutOfDrive: () => undefined,
}));

function Saver() {
  useAutoSave();
  return null;
}
const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

describe('useAutoSave', () => {
  let appState: (s: AppStateStatus) => void = () => undefined;
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockReleased = false;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      appState = f;
      return { remove: () => undefined };
    });
    await render(<Saver />);
    await wait(2000); // the save when the app opens
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it('saves birds ticked one after the other once', async () => {
    mockChange({ tableName: 'observation' });
    await wait(5000);
    mockChange({ tableName: 'observation' });
    await wait(5000);
    expect(syncWithDrive).not.toHaveBeenCalled();
    await wait(4000);
    expect(syncWithDrive).toHaveBeenCalledTimes(1);
  });

  it('does not wait when the app is put away', async () => {
    mockChange({ tableName: 'observation' });
    await wait(100);
    appState('background');
    await wait(0);
    expect(syncWithDrive).toHaveBeenCalledTimes(1);
  });

  it('leaves the journal alone once the page is going away', async () => {
    mockChange({ tableName: 'observation' });
    await wait(100);
    jest.clearAllMocks();
    mockReleased = true;
    appState('background');
    await wait(20_000);
    expect(mockSelect).not.toHaveBeenCalled();
    expect(syncWithDrive).not.toHaveBeenCalled();
  });

  it('looks for what other devices saved while it is open, and on every return', async () => {
    await wait(31_000);
    expect(syncWithDrive).toHaveBeenCalledTimes(1);
    appState('background');
    await wait(100);
    appState('active');
    await wait(2000);
    expect(syncWithDrive).toHaveBeenCalledTimes(2);
  });

  it('marks the journal once for a whole import', async () => {
    for (let i = 0; i < 500; i++) mockChange({ tableName: 'observation' });
    await wait(100);
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });
});
