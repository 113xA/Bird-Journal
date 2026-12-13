import { distanceM, type Geometry, inBBox, pointInGeometry } from './geo';

describe('distanceM', () => {
  it('measures Paris to London at about 344 km', () => {
    const d = distanceM({ lat: 48.8566, lon: 2.3522 }, { lat: 51.5074, lon: -0.1278 });
    expect(d / 1000).toBeCloseTo(343.5, 0);
  });
  it('is zero for the same point', () => {
    expect(distanceM({ lat: 1, lon: 1 }, { lat: 1, lon: 1 })).toBe(0);
  });
});

describe('pointInGeometry', () => {
  const square: Geometry = {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ],
  };
  it('handles holes', () => {
    expect(pointInGeometry([2, 2], square)).toBe(true);
    expect(pointInGeometry([5, 5], square)).toBe(false);
    expect(pointInGeometry([11, 5], square)).toBe(false);
  });
  it('handles multipolygons', () => {
    const multi: Geometry = {
      type: 'MultiPolygon',
      coordinates: [
        square.coordinates,
        [
          [
            [20, 20],
            [21, 20],
            [21, 21],
            [20, 20],
          ],
        ],
      ],
    };
    expect(pointInGeometry([20.8, 20.2], multi)).toBe(true);
  });
});

describe('inBBox', () => {
  it('checks bounds inclusively', () => {
    expect(inBBox([0, 0], [0, 0, 1, 1])).toBe(true);
    expect(inBBox([2, 0], [0, 0, 1, 1])).toBe(false);
  });
});
