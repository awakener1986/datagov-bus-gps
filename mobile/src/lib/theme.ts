import { File, Paths } from 'expo-file-system';
import type { MapStyleElement } from 'react-native-maps';

export type ThemeName = 'light' | 'dark';

const lightColors = {
  background: '#F5F8F7',
  surface: '#FFFFFF',
  text: '#172D27',
  textSecondary: '#64786F',
  textMuted: '#73847D',
  eyebrow: '#507066',
  border: '#E8EFEC',
  error: '#9C4A16',
  accent: '#147D64',
  button: '#FFFFFF',
  buttonText: '#174C3E',
  switchTrackOff: '#CBD5D1',
  switchTrackOn: '#9BD7C3',
};

export type ThemeColors = typeof lightColors;

export const themeColors: Record<ThemeName, ThemeColors> = {
  light: lightColors,
  dark: {
    background: '#0F1715',
    surface: '#1A2421',
    text: '#E6EFEB',
    textSecondary: '#A3B5AD',
    textMuted: '#8FA39A',
    eyebrow: '#8FB5A7',
    border: '#2C3A35',
    error: '#F2A679',
    accent: '#3DBB96',
    button: '#24312D',
    buttonText: '#A9DCCB',
    switchTrackOff: '#44544E',
    switchTrackOn: '#2A6E5A',
  },
};

export const mapStyles: Record<ThemeName, MapStyleElement[]> = {
  // Android ignores an undefined style, so an empty one is needed to restore the default map.
  light: [],
  dark: [
    { elementType: 'geometry', stylers: [{ color: '#1E2926' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#9DB0A8' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#16201D' }] },
    { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1D3529' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#3A4844' }] },
    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#55665F' }] },
    { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2C3A36' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0E2230' }] },
  ],
};

const themeFile = () => new File(Paths.document, 'theme.txt');

export function loadTheme(): ThemeName {
  try {
    const file = themeFile();
    return file.exists && file.textSync() === 'dark' ? 'dark' : 'light';
  } catch (caught) {
    console.warn('Could not read the saved theme.', caught);
    return 'light';
  }
}

export function saveTheme(theme: ThemeName): void {
  try {
    themeFile().writeSync(theme);
  } catch (caught) {
    console.warn('Could not save the theme.', caught);
  }
}
