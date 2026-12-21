export interface TaxonSummary {
  id: string;
  rank: 'species' | 'subspecies';
  parentId: string | null;
  sci: string;
  nameFr: string | null;
  nameEn: string | null;
  orderSci: string | null;
  familySci: string | null;
  familyEn: string | null;
  iucn: string | null;
  wpStatus: 'regular' | 'accidental' | null;
}

export interface Region {
  id: string;
  level: 'continent' | 'country' | 'admin1' | 'admin2' | 'virtual';
  parentId: string | null;
  nameFr: string;
  nameEn: string;
  bbox: [number, number, number, number] | null;
}

export type ResidenceStatus =
  'resident' | 'breeder' | 'seasonal' | 'winterer' | 'migrant' | 'present' | 'vagrant';

export interface ProfileSection {
  section: string;
  lang: string;
  text: string;
  sourceId: string;
  sourceUrl: string | null;
}

export interface Trait {
  key: string;
  min: number | null;
  max: number | null;
  unit: string | null;
  valueText: string | null;
  sourceId: string;
}

export interface Media {
  id: string;
  kind: 'image' | 'audio';
  role: string;
  url: string;
  author: string | null;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string;
  isAi: boolean;
  isNc: boolean;
  extra: Record<string, unknown>;
}

export interface Profile {
  sections: ProfileSection[];
  traits: Trait[];
  media: Media[];
  links: Record<string, string>;
}

export interface Source {
  id: string;
  name: string;
  url: string;
  license: string;
  attribution: string;
}
