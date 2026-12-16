import 'maplibre-gl/dist/maplibre-gl.css';

import {
  type GeoJSONSource,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import { useEffect, useLayoutEffect, useRef } from 'react';

import { useTheme } from '@/ui/theme';

import {
  CLUSTER,
  CLUSTER_LAYER,
  COUNT_LAYER,
  ONLINE_STYLE_URL,
  POINT_LAYER,
  readPress,
  SOURCE_ID,
  COUNT_FONT,
  sightingColors,
} from './mapStyle';
import type { SightingsMapProps } from './SightingsMap.types';
import { MAP_WORKER_URL } from './workerUrl';

setWorkerUrl(MAP_WORKER_URL);

const PADDING = 48;

/** Web map: maplibre-gl in a plain div, with a clustered GeoJSON source of sightings. */
export function SightingsMap({
  points,
  frame,
  onOpenSighting,
  accessibilityLabel,
}: SightingsMapProps) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const ready = useRef(false);
  const latest = useRef({ points, frame, onOpenSighting });
  useLayoutEffect(() => {
    latest.current = { points, frame, onOpenSighting };
  });

  useEffect(() => {
    if (!box.current) return;
    const m = new MapLibreMap({
      container: box.current,
      style: ONLINE_STYLE_URL,
      center: [10, 48],
      zoom: 3,
      attributionControl: { compact: true },
    });
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    m.on('load', () => {
      const c = sightingColors(theme);
      m.addSource(SOURCE_ID, {
        type: 'geojson',
        data: latest.current.points,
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
          'text-font': [COUNT_FONT],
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
      ready.current = true;
      fit(m, latest.current.frame, false);
    });
    m.on('click', [CLUSTER_LAYER, POINT_LAYER], (e) => {
      const press = readPress(e.features ?? []);
      if (!press) return;
      if (press.kind === 'sighting') {
        latest.current.onOpenSighting(press.speciesId, press.id);
        return;
      }
      const src = m.getSource<GeoJSONSource>(SOURCE_ID);
      void src?.getClusterExpansionZoom(press.clusterId).then((zoom) => {
        m.easeTo({ center: press.coordinates, zoom });
      });
    });
    for (const id of [CLUSTER_LAYER, POINT_LAYER]) {
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''));
    }
    return () => {
      ready.current = false;
      map.current = null;
      m.remove();
    };
    // The map is created once; colours follow the theme at creation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    m.getSource<GeoJSONSource>(SOURCE_ID)?.setData(points);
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
