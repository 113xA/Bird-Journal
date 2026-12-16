/* global jest */
// Reanimated 4.7's own mock still initialises native code and fails under jest-expo, so this
// replaces it with what the app uses: plain views, and entrance animations that do nothing.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const animation = new Proxy({}, { get: () => () => animation });
  return {
    __esModule: true,
    default: { View },
    FadeIn: animation,
    FadeInDown: animation,
  };
});
