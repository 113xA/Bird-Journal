import { act, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';

import { DriveNotice } from './DriveNotice';

let mockArrived = 0;
let mockPath = '/';
jest.mock('./autoSave', () => ({ useDriveArrivals: () => mockArrived }));
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
// useNotice lives beside the bird queries, whose database does not load here.
jest.mock('@/db/DataProvider', () => ({}));

const text = (count: number) => i18n.t('backup.drive.arrived', { count });

beforeEach(() => {
  jest.useFakeTimers();
  mockArrived = 0;
  mockPath = '/';
});
afterEach(() => jest.useRealTimers());

it('counts only the new arrivals, for 6 seconds', async () => {
  const view = await render(<DriveNotice />);
  expect(screen.queryByText(text(0))).toBeNull();

  mockArrived = 2;
  await view.rerender(<DriveNotice />);
  expect(screen.getByText(text(2))).toBeTruthy();

  await act(() => jest.advanceTimersByTime(6000));
  expect(screen.queryByText(text(2))).toBeNull();

  mockArrived = 5;
  await view.rerender(<DriveNotice />);
  expect(screen.getByText(text(3))).toBeTruthy();
});

it('stays quiet in Settings', async () => {
  mockPath = '/settings';
  const view = await render(<DriveNotice />);
  mockArrived = 2;
  await view.rerender(<DriveNotice />);
  expect(screen.queryByText(text(2))).toBeNull();
});
