import { Platform } from 'react-native';

/**
 * Least space kept free at the bottom of a screen. Some Android phones (seen on a Samsung) draw
 * the gesture bar over the app but report no inset for it, which put the tab bar underneath.
 */
export const MIN_BOTTOM = Platform.OS === 'android' ? 24 : 0;

export const bottomInset = (reported: number): number => Math.max(reported, MIN_BOTTOM);
