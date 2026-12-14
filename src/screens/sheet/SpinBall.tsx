// Poké Ball che gira quando il Pokémon entra o esce dalla squadra
import { Animated, Easing } from 'react-native';
import { useRunOnChange } from '../../ui/motion';
import { PokeBall } from '../../ui/icons';

/** la Poké Ball gira e rimbalza quando il Pokémon entra o esce dalla squadra */
export function SpinBall({ on }: { on: boolean; color?: string }) {
  const a = useRunOnChange(on, 620, Easing.out(Easing.back(2)));
  return (
    <Animated.View
      style={{
        transform: [
          { rotate: a.interpolate({ inputRange: [0, 1], outputRange: [on ? '-360deg' : '360deg', '0deg'] }) },
          { scale: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1.35, 1] }) },
        ],
      }}
    >
      <PokeBall size={24} on={on} />
    </Animated.View>
  );
}
