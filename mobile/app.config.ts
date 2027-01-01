import type { ConfigContext, ExpoConfig } from 'expo/config';
import packageInfo from './package.json';

export default ({ config }: ConfigContext): ExpoConfig => {
  const mapsApiKey = process.env.GOOGLE_MAPS_API_KEY;
  const plugins: NonNullable<ExpoConfig['plugins']> = [...(config.plugins ?? [])];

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
    slug: 't561-bus-tracker',
    version: packageInfo.version,
    android: {
      ...config.android,
      package: 'my.datagov.t561bustracker',
    },
    plugins,
  };
};
