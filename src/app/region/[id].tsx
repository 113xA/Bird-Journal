import { useLocalSearchParams } from 'expo-router';

import { RegionScreen } from '@/features/places/RegionScreen';

export default function RegionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RegionScreen regionId={id} />;
}
