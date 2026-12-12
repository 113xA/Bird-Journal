export interface WikidataTaxon {
  sci: string;
  qid: string;
  iucn: string | null;
  image: string | null;
  ebird: string | null;
  xenoCanto: string | null;
  gbif: string | null;
  frwiki: string | null;
  enwiki: string | null;
}

const IUCN_CODES: Record<string, string> = {
  'least concern': 'LC',
  'near threatened': 'NT',
  vulnerable: 'VU',
  endangered: 'EN',
  'critically endangered': 'CR',
  'extinct in the wild': 'EW',
  extinct: 'EX',
  'data deficient': 'DD',
};

export function iucnCode(label: string | undefined): string | null {
  return label ? (IUCN_CODES[label.trim().toLowerCase()] ?? null) : null;
}

export function buildTaxaQuery(names: string[]): string {
  const values = names.map((n) => JSON.stringify(n)).join(' ');
  return `SELECT ?item ?sci ?statusLabel ?image ?ebird ?xc ?gbif ?frwiki ?enwiki WHERE {
  VALUES ?sci { ${values} }
  ?item wdt:P225 ?sci; wdt:P105 wd:Q7432.
  OPTIONAL { ?item wdt:P141 ?status. ?status rdfs:label ?statusLabel. FILTER(LANG(?statusLabel) = "en") }
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?item wdt:P3444 ?ebird }
  OPTIONAL { ?item wdt:P2426 ?xc }
  OPTIONAL { ?item wdt:P846 ?gbif }
  OPTIONAL { ?frwiki schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> }
  OPTIONAL { ?enwiki schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }
}`;
}

type Binding = Record<string, { value: string } | undefined>;

const wikiTitle = (url: string | undefined) =>
  url ? decodeURIComponent(url.slice(url.lastIndexOf('/') + 1)).replace(/_/g, ' ') : null;
const commonsFile = (url: string | undefined) =>
  url ? decodeURIComponent(url.slice(url.lastIndexOf('/') + 1)) : null;

/**
 * One result per scientific name. When several items share a name (homonyms, duplicates),
 * the item with an eBird ID wins, then the one with the most data.
 */
export function parseTaxaBindings(bindings: Binding[]): Map<string, WikidataTaxon> {
  const byItem = new Map<string, WikidataTaxon>();
  for (const b of bindings) {
    const qid = b.item?.value.split('/').pop();
    const sci = b.sci?.value;
    if (!qid || !sci) continue;
    const prev = byItem.get(qid);
    byItem.set(qid, {
      sci,
      qid,
      iucn: prev?.iucn ?? iucnCode(b.statusLabel?.value),
      image: prev?.image ?? commonsFile(b.image?.value),
      ebird: prev?.ebird ?? b.ebird?.value ?? null,
      xenoCanto: prev?.xenoCanto ?? b.xc?.value ?? null,
      gbif: prev?.gbif ?? b.gbif?.value ?? null,
      frwiki: prev?.frwiki ?? wikiTitle(b.frwiki?.value),
      enwiki: prev?.enwiki ?? wikiTitle(b.enwiki?.value),
    });
  }
  const score = (t: WikidataTaxon) =>
    (t.ebird ? 10 : 0) +
    [t.iucn, t.image, t.frwiki, t.enwiki, t.xenoCanto, t.gbif].filter(Boolean).length;
  const bySci = new Map<string, WikidataTaxon>();
  for (const t of byItem.values()) {
    const prev = bySci.get(t.sci);
    if (!prev || score(t) > score(prev)) bySci.set(t.sci, t);
  }
  return bySci;
}
