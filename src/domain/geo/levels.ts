export interface RegionNode {
  id: string;
  level: string;
  parentId: string | null;
}

export interface RegionLevels {
  continentId: string | null;
  countryId: string | null;
  admin1Id: string | null;
  admin2Id: string | null;
}

/** Walks from the smallest region containing a point up to its continent. */
export function levelsFrom(startId: string, byId: Map<string, RegionNode>): RegionLevels {
  const out: RegionLevels = { continentId: null, countryId: null, admin1Id: null, admin2Id: null };
  const key = {
    continent: 'continentId',
    country: 'countryId',
    admin1: 'admin1Id',
    admin2: 'admin2Id',
  } as const;
  let node = byId.get(startId);
  for (let guard = 0; node && guard < 10; guard++) {
    const k = key[node.level as keyof typeof key];
    if (k) out[k] = node.id;
    node = node.parentId ? byId.get(node.parentId) : undefined;
  }
  return out;
}
