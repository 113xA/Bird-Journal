import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  type GeoJSONSourceRef,
  Layer,
  Map,
} from '@maplibre/maplibre-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';

import { useTheme } from '@/ui/theme';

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
import type { SightingsMapProps } from './SightingsMap.types';

const PADDING = { top: 48, right: 48, bottom: 48, left: 48 };

/** Android map: MapLibre Native with a clustered GeoJSON source of sightings. */
export function SightingsMap({
  points,
  frame,
  onOpenSighting,
  accessibilityLabel,
}: SightingsMapProps) {
  const theme = useTheme();
  const c = sightingColors(theme);
  const camera = useRef<CameraRef>(null);
  const source = useRef<GeoJSONSourceRef>(null);

  useEffect(() => {
    if (frame) camera.current?.fitBounds(frame, { padding: PADDING, duration: 400 });
  }, [frame]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={ONLINE_STYLE_URL}
      accessibilityLabel={accessibilityLabel}
      attribution
      // Unlike a surface view, this one keeps to the round corners of the window.
      androidView="texture"
    >
      <Camera ref={camera} initialViewState={{ center: [10, 48], zoom: 3 }} />
      <GeoJSONSource
        ref={source}
        id={SOURCE_ID}
        data={points}
        cluster
        clusterRadius={CLUSTER.radius}
        clusterMaxZoom={CLUSTER.maxZoom}
        onPress={(e) => {
          const press = readPress(e.nativeEvent.features);
          if (!press) return;
          if (press.kind === 'sighting') {
            onOpenSighting(press.speciesId, press.id);
            return;
          }
          void source.current?.getClusterExpansionZoom(press.clusterId).then((zoom) => {
            camera.current?.flyTo({ center: press.coordinates, zoom, duration: 400 });
          });
        }}
      >
        <Layer
          id={CLUSTER_LAYER}
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-color': c.cluster,
            'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
            'circle-stroke-width': 2,
            'circle-stroke-color': c.ring,
          }}
        />
        <Layer
          id={COUNT_LAYER}
          type="symbol"
          filter={['has', 'point_count']}
          layout={{
            'text-field': ['get', 'point_count_abbreviated'],
            'text-size': 13,
            // OpenFreeMap serves this font.
            'text-font': ['Noto Sans Bold'],
            'text-allow-overlap': true,
          }}
          paint={{ 'text-color': c.count }}
        />
        <Layer
          id={POINT_LAYER}
          type="circle"
          filter={['!', ['has', 'point_count']]}
          paint={{
            'circle-color': ['case', ['get', 'lifer'], c.lifer, c.point],
            'circle-radius': 8,
            'circle-stroke-width': 2,
            'circle-stroke-color': c.ring,
          }}
        />
      </GeoJSONSource>
    </Map>
  );
}
