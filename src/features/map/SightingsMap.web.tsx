import 'maplibre-gl/dist/maplibre-gl.css';

import {
  type GeoJSONSource,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'react-native';

import { useTheme } from '@/ui/theme';
import type { Theme } from '@/ui/tokens';
import { useOnline } from '@/web/useOnline';

import {
  CLUSTER,
  CLUSTER_LAYER,
  COUNT_LAYER,
  ONLINE_STYLE_URL,
  POINT_LAYER,
  readPress,
  SOURCE_ID,
  sightingColors,
} from './mapStyle';
import { buildOfflineStyle, localManifest, warmOfflineCache } from './offline/runtime.web';
import type { SightingsMapProps } from './SightingsMap.types';
import { MAP_WORKER_URL } from './workerUrl';

setWorkerUrl(MAP_WORKER_URL);

const PADDING = 48;
/** OpenFreeMap serves a bold Noto; the offline fonts stop at Medium. */
const FONT = { online: 'Noto Sans Bold', offline: 'Noto Sans Medium' } as const;
const EMPTY: StyleSpecification = { version: 8, sources: {}, layers: [] };

/**
 * Web map: maplibre-gl in a plain div, with a clustered GeoJSON source of sightings. Online it
 * uses OpenFreeMap; offline it switches to the bundled world basemap plus downloaded packs.
 */
export function SightingsMap({
  points,
  frame,
  onOpenSighting,
  accessibilityLabel,
}: SightingsMapProps) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const { i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
  const online = useOnline();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef({ points, frame, onOpenSighting, theme, font: FONT.online as string });
  useLayoutEffect(() => {
    latest.current = {
      points,
      frame,
      onOpenSighting,
      theme,
      font: online ? FONT.online : FONT.offline,
    };
  });

  useEffect(() => {
    if (!box.current) return;
    const m = new MapLibreMap({
      container: box.current,
      style: EMPTY,
      center: [10, 48],
      zoom: 3,
      attributionControl: { compact: true },
    });
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    let framed = false;
    // Every style change drops sources and layers: add the sightings back each time.
    m.on('style.load', () => {
      addSightings(m, latest.current.points, latest.current.theme, latest.current.font);
      if (!framed) {
        fit(m, latest.current.frame, false);
        framed = true;
      }
    });
    m.on('click', [CLUSTER_LAYER, POINT_LAYER], (e) => {
      const press = readPress(e.features ?? []);
      if (!press) return;
      if (press.kind === 'sighting') {
        latest.current.onOpenSighting(press.speciesId, press.id);
        return;
      }
      void m
        .getSource<GeoJSONSource>(SOURCE_ID)
        ?.getClusterExpansionZoom(press.clusterId)
        .then((zoom) => m.easeTo({ center: press.coordinates, zoom }));
    });
    for (const id of [CLUSTER_LAYER, POINT_LAYER]) {
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
    }
    return () => {
      map.current = null;
      m.remove();
    };
  }, []);

  // Pick the basemap: online style, or the offline one when the browser is offline.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let live = true;
    if (online) {
      m.setStyle(ONLINE_STYLE_URL);
      // Keep the offline basemap ready in the service worker cache for later.
      const timer = setTimeout(() => {
        void localManifest().then((man) => man && warmOfflineCache(man));
      }, 5000);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }
    void localManifest()
      .then((man) => (man ? buildOfflineStyle(man, dark, lang) : null))
      .then((style) => {
        // The offline style is plain style-spec JSON built for the shared spec version.
        if (live && style) m.setStyle(style as unknown as StyleSpecification);
      })
      .catch((e: unknown) => console.warn('Offline basemap unavailable', e));
    return () => {
      live = false;
    };
  }, [online, dark, lang]);

  useEffect(() => {
    const m = map.current;
    const src = m?.getSource<GeoJSONSource>(SOURCE_ID);
    if (!m || !src) return;
    src.setData(points);
    fit(m, frame, true);
  }, [points, frame]);

  return (
    <div
      ref={box}
      role="region"
      aria-label={accessibilityLabel}
      style={{ position: 'absolute', inset: 0 }}
    />
  );
}

function addSightings(
  m: MapLibreMap,
  points: SightingsMapProps['points'],
  theme: Theme,
  font: string,
) {
  if (m.getSource(SOURCE_ID)) return;
  const c = sightingColors(theme);
  m.addSource(SOURCE_ID, {
    type: 'geojson',
    data: points,
    cluster: true,
    clusterRadius: CLUSTER.radius,
    clusterMaxZoom: CLUSTER.maxZoom,
  });
  m.addLayer({
    id: CLUSTER_LAYER,
    type: 'circle',
    source: SOURCE_ID,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': c.cluster,
      'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
      'circle-stroke-width': 2,
      'circle-stroke-color': c.ring,
    },
  });
  m.addLayer({
    id: COUNT_LAYER,
    type: 'symbol',
    source: SOURCE_ID,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-size': 13,
      'text-font': [font],
      'text-allow-overlap': true,
    },
    paint: { 'text-color': c.count },
  });
  m.addLayer({
    id: POINT_LAYER,
    type: 'circle',
    source: SOURCE_ID,
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': ['case', ['get', 'lifer'], c.lifer, c.point],
      'circle-radius': 8,
      'circle-stroke-width': 2,
      'circle-stroke-color': c.ring,
    },
  });
}

function fit(m: MapLibreMap, frame: SightingsMapProps['frame'], animate: boolean) {
  if (!frame) return;
  const [w, s, e, n] = frame;
  m.fitBounds(
    [
      [w, s],
      [e, n],
    ],
    { padding: PADDING, maxZoom: 12, animate },
  );
}
