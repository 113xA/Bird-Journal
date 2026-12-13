import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import type { TaxonSummary } from '@/db/reference/types';

import { ConfirmSighting } from './ConfirmSighting';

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
    const onSave = jest.fn();
    await render(
      <ConfirmSighting
        taxon={robin}
        location={{ status: 'ready', fix: { lat: 48.85, lon: 2.35, accuracyM: 12 } }}
        placeName="Paris"
        saving={false}
        onSave={onSave}
      />,
    );
    expect(screen.getByText('European Robin')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('−'));
    await fireEvent.press(screen.getByLabelText('+'));
    await fireEvent.press(screen.getByText('Save sighting'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({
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
        saving={false}
        onSave={jest.fn()}
      />,
    );
    expect(screen.getByText(/Location denied/)).toBeTruthy();
  });
});
