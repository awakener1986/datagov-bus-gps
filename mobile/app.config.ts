import type { ConfigContext, ExpoConfig } from 'expo/config';
import packageInfo from './package.json';

// react-native-maps uses WorkManager, which creates these classes by reflection. Without these rules,
// R8 strips their constructors and release builds crash on launch.
const workManagerKeepRules = [
  '-keep class * extends androidx.room.RoomDatabase { void <init>(); }',
  '-keep class * extends androidx.work.InputMerger { void <init>(); }',
].join('\n');

export default ({ config }: ConfigContext): ExpoConfig => {
  const mapsApiKey = process.env.GOOGLE_MAPS_API_KEY;
  const plugins: NonNullable<ExpoConfig['plugins']> = [
    ...(config.plugins ?? []),
    ['expo-build-properties', { android: { extraProguardRules: workManagerKeepRules } }],
  ];

  if (mapsApiKey) {
    plugins.push([
      'react-native-maps',
      {
        androidGoogleMapsApiKey: mapsApiKey,
      },
    ]);
  }

  return {
    ...config,
    name: 'T561 Bus Tracker',
    slug: 'datagov-bus-gps',
    owner: 'awakener1986',
    version: packageInfo.version,
    android: {
      ...config.android,
      package: 'my.datagov.t561bustracker',
    },
    plugins,
  };
};
