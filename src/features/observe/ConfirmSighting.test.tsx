import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import type { TaxonSummary } from '@/db/reference/types';

import { ConfirmSighting, type SightingDraft } from './ConfirmSighting';

const robin: TaxonSummary = {
  id: 'erithacus_rubecula',
  rank: 'species',
  parentId: null,
  sci: 'Erithacus rubecula',
  nameFr: 'Rougegorge familier',
  nameEn: 'European Robin',
  orderSci: 'Passeriformes',
  familySci: 'Muscicapidae',
  familyEn: null,
  iucn: 'LC',
  wpStatus: 'regular',
};

describe('ConfirmSighting', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('saves with defaults in one tap, and the count stepper never goes below 1', async () => {
    const onSave = jest.fn(async (_d: SightingDraft) => {});
    await render(
      <ConfirmSighting
        taxon={robin}
        location={{ status: 'ready', fix: { lat: 48.85, lon: 2.35, accuracyM: 12 } }}
        placeName="Paris"
        siteName={null}
        saving={false}
        onSave={onSave}
      />,
    );
    expect(screen.getByText('European Robin')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Decrease count'));
    await fireEvent.press(screen.getByLabelText('Increase count'));
    await fireEvent.press(screen.getByText('Save sighting'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      count: 2,
      certainty: 'certain',
      heardOnly: false,
    });
  });

  it('reports a denied location instead of a place', async () => {
    await render(
      <ConfirmSighting
        taxon={robin}
        location={{ status: 'denied' }}
        placeName={null}
        siteName={null}
        saving={false}
        onSave={jest.fn(async () => {})}
      />,
    );
    expect(screen.getByText(/Location denied/)).toBeTruthy();
  });

  it('accepts a digits-only date and blocks saving on an invalid one', async () => {
    const onSave = jest.fn(async (_d: SightingDraft) => {});
    await render(
      <ConfirmSighting
        taxon={robin}
        location={{ status: 'unavailable' }}
        placeName={null}
        siteName={null}
        saving={false}
        onSave={onSave}
      />,
    );
    await fireEvent.press(screen.getByText(/More details/));
    await fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '20261216');
    await fireEvent.changeText(screen.getByLabelText('Time (HH:MM)'), '0730');
    expect(screen.queryByText('Invalid date or time.')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-13-01');
    expect(screen.getByText('Invalid date or time.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save sighting'));
    expect(onSave).not.toHaveBeenCalled();
  });
});
