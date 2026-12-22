import {
  Pressable as BasePressable,
  type PressableProps,
  Switch as BaseSwitch,
  type SwitchProps,
  TextInput as BaseTextInput,
} from 'react-native';
import type { ComponentProps } from 'react';

import { playEffect } from '@/features/sound/effects';

/*
 * React Native's own controls, each with its sound. On the web one listener hears them all, see
 * `touch.web.tsx` and `features/sound/actionSounds.ts`.
 */

export function Pressable({ onPress, ...props }: PressableProps) {
  return (
    <BasePressable
      {...props}
      onPress={
        onPress &&
        ((e) => {
          playEffect('tap');
          onPress(e);
        })
      }
    />
  );
}

export function Switch({ onValueChange, ...props }: SwitchProps) {
  return (
    <BaseSwitch
      {...props}
      onValueChange={(on) => {
        playEffect(on ? 'on' : 'off');
        return onValueChange?.(on);
      }}
    />
  );
}

export function TextInput({ onChangeText, ...props }: ComponentProps<typeof BaseTextInput>) {
  return (
    <BaseTextInput
      {...props}
      onChangeText={(text) => {
        playEffect('type');
        onChangeText?.(text);
      }}
    />
  );
}
