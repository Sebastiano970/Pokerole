import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from './state/store';
import { NavProvider } from './state/nav';
import { OverlayProvider } from './ui/overlay';
import Root from './screens/Root';
import { CloudPrompts } from './screens/home/CloudSection';
import { TradeProvider } from './state/trades';
import { UpdatePrompt } from './screens/home/UpdatePrompt';
import { NotesProvider } from './state/notes';
import { ThemeFlipHost } from './ui/ThemeFlip';
import { SystemHost } from './screens/system/SystemHost';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Gate() {
  const { ready, c } = useStore();
  useEffect(() => {
    // il fondo della finestra si vede sotto la barra di navigazione di Android: stesso colore della barra dell'app
    SystemUI.setBackgroundColorAsync(c.surface).catch(() => {});
  }, [c.surface]);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <>
      <StatusBar style="light" />
      <TradeProvider>
        <NotesProvider>
          <ThemeFlipHost>
            <Root />
          </ThemeFlipHost>
          <CloudPrompts />
          <UpdatePrompt />
          <SystemHost />
        </NotesProvider>
      </TradeProvider>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <NavProvider>
          <OverlayProvider>
            <Gate />
          </OverlayProvider>
        </NavProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
