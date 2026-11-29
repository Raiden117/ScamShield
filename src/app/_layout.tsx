import { DarkTheme, DefaultTheme, type Theme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { Colors } from '@/constants/theme';

// Prevent splash from auto-hiding before asset loading is complete
SplashScreen.preventAutoHideAsync();

const ScamShieldDarkTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.dark.accent,
    background: Colors.dark.background,
    card: Colors.dark.surface,
    text: Colors.dark.text,
    border: Colors.dark.border,
    notification: Colors.dark.danger,
  },
};

const ScamShieldLightTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.light.accent,
    background: Colors.light.background,
    card: Colors.light.surface,
    text: Colors.light.text,
    border: Colors.light.border,
    notification: Colors.light.danger,
  },
};

export default function TabLayout() {
  const colorScheme = useColorScheme();

  // Default to dark for ScamShield's dark-first design
  const activeScheme = colorScheme === 'light' ? 'light' : 'dark';

  return (
    <ThemeProvider value={activeScheme === 'dark' ? ScamShieldDarkTheme : ScamShieldLightTheme}>
      <StatusBar style={activeScheme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
