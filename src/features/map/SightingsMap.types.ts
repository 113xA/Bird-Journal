import type { SightingCollection } from '@/domain/map/features';

export interface SightingsMapProps {
  points: SightingCollection;
  /** [west, south, east, north] to frame when the points change, or null to keep the view. */
  frame: [number, number, number, number] | null;
  onOpenSighting: (speciesId: string, observationId: string) => void;
  /** Read by screen readers in place of the map canvas. */
  accessibilityLabel: string;
}
