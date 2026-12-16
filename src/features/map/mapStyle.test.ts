import { readPress } from './mapStyle';

describe('readPress', () => {
  it('reads a cluster', () => {
    expect(
      readPress([
        { properties: { cluster_id: 7 }, geometry: { type: 'Point', coordinates: [4.3, 50.8] } },
      ]),
    ).toEqual({ kind: 'cluster', clusterId: 7, coordinates: [4.3, 50.8] });
  });

  it('reads a sighting', () => {
    expect(readPress([{ properties: { id: 'o1', speciesId: 'robin', lifer: true } }])).toEqual({
      kind: 'sighting',
      speciesId: 'robin',
      id: 'o1',
    });
  });

  it('ignores anything else', () => {
    expect(readPress([])).toBeNull();
    expect(readPress([{ properties: { name: 'Paris' } }])).toBeNull();
  });
});
