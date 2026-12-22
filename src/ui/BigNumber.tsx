import { Text } from './Text';

/** The number a page is about. On the web its digits turn like the wheels of an odometer. */
export function BigNumber({ value }: { value: number }) {
  return (
    <Text variant="speciesName" style={{ fontSize: 64, fontVariant: ['tabular-nums'] }}>
      {value}
    </Text>
  );
}
