import { shardOf } from './shard';

describe('shardOf', () => {
  it('is stable and two hex digits', () => {
    expect(shardOf('pica_pica')).toBe(shardOf('pica_pica'));
    expect(shardOf('pica_pica')).toMatch(/^[0-9a-f]{2}$/);
  });
  it('spreads ids across shards', () => {
    const ids = Array.from({ length: 2000 }, (_, i) => `taxon_${i}`);
    expect(new Set(ids.map(shardOf)).size).toBeGreaterThan(200);
  });
});
