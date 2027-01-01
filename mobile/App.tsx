import { StatusBar } from 'expo-status-bar';
import packageInfo from './package.json';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import MapView, { Callout, Marker, PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { T561BusIcon } from './src/components/T561BusIcon';
import {
  findCheckpointPassages,
  type ObservedBusPosition,
} from './src/lib/checkpointAlert';
import {
  fetchT561Stops,
  fetchT561Snapshot,
  POLL_INTERVAL_MS,
  T561Bus,
  T561Stop,
} from './src/lib/gtfsRealtime';
import {
  loadTheme,
  mapStyles,
  saveTheme,
  themeColors,
  type ThemeColors,
  type ThemeName,
} from './src/lib/theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const DEFAULT_BUS_LOCATION = {
  latitude: 3.0414985359397497,
  longitude: 101.7049162076782,
};

const INITIAL_REGION: Region = {
  ...DEFAULT_BUS_LOCATION,
  latitudeDelta: 0.055,
  longitudeDelta: 0.055,
};

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatSpeed(speedMetersPerSecond: number | null): string {
  return speedMetersPerSecond === null
    ? '—'
    : `${Math.round(speedMetersPerSecond * 3.6)} km/h`;
}

function BusMarker({ bus }: { bus: T561Bus }) {
  return (
    <Marker
      coordinate={{ latitude: bus.latitude, longitude: bus.longitude }}
      title={`Rapid bus T561 · ${bus.vehicleId}`}
      description={`Speed ${formatSpeed(bus.speedMetersPerSecond)} · Heading ${
        bus.bearing === null ? '—' : `${Math.round(bus.bearing)}°`
      }`}
      anchor={{ x: 0.5, y: 0.96 }}
    >
      <T561BusIcon />
      <Callout>
        <View style={markerStyles.callout}>
          <Text style={markerStyles.calloutTitle}>Rapid bus T561</Text>
          <Text style={markerStyles.calloutText}>Vehicle {bus.vehicleId}</Text>
          <Text style={markerStyles.calloutText}>
            {formatSpeed(bus.speedMetersPerSecond)} ·{' '}
            {bus.bearing === null ? 'Heading unavailable' : `${Math.round(bus.bearing)}°`}
          </Text>
        </View>
      </Callout>
    </Marker>
  );
}

function StopMarker({ stop }: { stop: T561Stop }) {
  return (
    <Marker
      coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
      title={stop.name}
      description={`T561 bus stop · Stop ID ${stop.stopId}`}
      zIndex={1}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <View style={markerStyles.stopMarker}>
        <View style={markerStyles.stopDot} />
      </View>
      <Callout>
        <View style={markerStyles.callout}>
          <Text style={markerStyles.calloutTitle}>{stop.name}</Text>
          <Text style={markerStyles.calloutText}>T561 bus stop · Stop ID {stop.stopId}</Text>
        </View>
      </Callout>
    </Marker>
  );
}

export default function App() {
  const mapRef = useRef<MapView>(null);
  const [theme, setTheme] = useState<ThemeName>(loadTheme);
  const colors = themeColors[theme];
  const styles = themedStyles[theme];
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [buses, setBuses] = useState<T561Bus[]>([]);
  const [stops, setStops] = useState<T561Stop[]>([]);
  const [stopsError, setStopsError] = useState<string | null>(null);
  const [checkpointAlertsEnabled, setCheckpointAlertsEnabled] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [matchedVehicles, setMatchedVehicles] = useState(0);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const stopsRef = useRef<T561Stop[]>([]);
  const checkpointAlertsEnabledRef = useRef(false);
  const previousBusPositionsRef = useRef(new Map<string, ObservedBusPosition>());
  const notifiedTripsRef = useRef(new Set<string>());

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setActive(nextState === 'active');
      if (nextState !== 'active') {
        previousBusPositionsRef.current.clear();
      }
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);

    void fetchT561Stops(controller.signal)
      .then((nextStops) => {
        if (!disposed) {
          stopsRef.current = nextStops;
          setStops(nextStops);
        }
      })
      .catch((caught: unknown) => {
        if (!disposed) {
          setStopsError(
            timedOut
              ? 'The static GTFS request timed out.'
              : caught instanceof Error
                ? caught.message
                : 'Could not load T561 bus stops.',
          );
        }
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      disposed = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  const handleCheckpointAlertToggle = async (enabled: boolean) => {
    setNotificationError(null);

    if (!enabled) {
      checkpointAlertsEnabledRef.current = false;
      setCheckpointAlertsEnabled(false);
      return;
    }

    try {
      const currentPermissions = await Notifications.getPermissionsAsync();
      let permissionStatus = currentPermissions.status;
      if (permissionStatus !== 'granted') {
        permissionStatus = (await Notifications.requestPermissionsAsync()).status;
      }

      if (permissionStatus !== 'granted') {
        checkpointAlertsEnabledRef.current = false;
        setCheckpointAlertsEnabled(false);
        setNotificationError('Allow notifications in Android settings to enable this alert.');
        return;
      }

      checkpointAlertsEnabledRef.current = true;
      setCheckpointAlertsEnabled(true);
    } catch (caught) {
      checkpointAlertsEnabledRef.current = false;
      setCheckpointAlertsEnabled(false);
      setNotificationError(
        caught instanceof Error ? caught.message : 'Could not enable checkpoint notifications.',
      );
    }
  };

  useEffect(() => {
    if (!active) {
      return;
    }

    let disposed = false;
    let requestInFlight = false;
    let requestController: AbortController | null = null;

    const poll = async () => {
      if (disposed || requestInFlight) {
        return;
      }

      requestInFlight = true;
      requestController = new AbortController();
      const timeout = setTimeout(() => requestController?.abort(), 20_000);

      try {
        const snapshot = await fetchT561Snapshot(requestController.signal);
        if (!disposed) {
          const observedAt = Date.now();
          const checkpointPassages = findCheckpointPassages(
            snapshot.buses,
            previousBusPositionsRef.current,
            stopsRef.current,
            observedAt,
          );
          previousBusPositionsRef.current = new Map(
            snapshot.buses.map((bus) => [bus.vehicleId, { bus, observedAt }]),
          );

          setBuses(snapshot.buses);
          setMatchedVehicles(snapshot.matchedVehicles);
          setLastChecked(snapshot.fetchedAt);
          setError(null);

          if (checkpointAlertsEnabledRef.current) {
            for (const bus of checkpointPassages) {
              const tripKey = bus.tripId ?? bus.vehicleId;
              if (notifiedTripsRef.current.has(tripKey)) {
                continue;
              }

              try {
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: 'T561 passed 32 Avenue Bukit Serdang',
                    body: `Bus ${bus.vehicleId} is moving toward Perumahan BS 9.`,
                    sound: 'default',
                    data: { route: 'T561', vehicleId: bus.vehicleId, tripId: bus.tripId },
                  },
                  trigger: null,
                });
                notifiedTripsRef.current.add(tripKey);
              } catch (caught) {
                setNotificationError(
                  caught instanceof Error
                    ? caught.message
                    : 'Could not show the T561 checkpoint notification.',
                );
              }
            }
          }
        }
      } catch (caught) {
        if (!disposed && !requestController.signal.aborted) {
          setError(caught instanceof Error ? caught.message : 'Could not load the live feed.');
        }
      } finally {
        clearTimeout(timeout);
        requestInFlight = false;
        requestController = null;
        if (!disposed) {
          setLoading(false);
        }
      }
    };

    void poll();
    const interval = setInterval(() => void poll(), POLL_INTERVAL_MS);

    return () => {
      disposed = true;
      clearInterval(interval);
      requestController?.abort();
    };
  }, [active]);

  const handleDarkModeToggle = (enabled: boolean) => {
    const nextTheme = enabled ? 'dark' : 'light';
    setTheme(nextTheme);
    saveTheme(nextTheme);
  };

  const recenter = () => {
    const bus = buses[0];
    mapRef.current?.animateToRegion(
      bus
        ? {
            latitude: bus.latitude,
            longitude: bus.longitude,
            latitudeDelta: 0.025,
            longitudeDelta: 0.025,
          }
        : {
            latitude: DEFAULT_BUS_LOCATION.latitude,
            longitude: DEFAULT_BUS_LOCATION.longitude,
            latitudeDelta: INITIAL_REGION.latitudeDelta,
            longitudeDelta: INITIAL_REGION.longitudeDelta,
          },
      350,
    );
  };

  const statusMessage = loading
    ? 'Connecting to the live feed…'
    : error
      ? buses.length > 0
        ? 'Showing last known bus positions; the live feed is unavailable.'
        : 'Could not check live T561 bus positions.'
      : buses.length > 0
        ? `${buses.length} T561 ${buses.length === 1 ? 'bus' : 'buses'} on the map`
        : matchedVehicles > 0
          ? 'T561 is in the feed, but GPS coordinates are unavailable.'
          : 'No live T561 buses are currently reported. Showing default location.';

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>RAPID KL · MRT FEEDER</Text>
          <Text style={styles.title}>T561 Bus Tracker</Text>
        </View>
        <View style={styles.routeBadge}>
          <Text style={styles.routeBadgeText}>T561</Text>
        </View>
      </View>

      <View style={styles.mapFrame}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={styles.map}
          initialRegion={INITIAL_REGION}
          customMapStyle={mapStyles[theme]}
          toolbarEnabled={false}
        >
          {stops.map((stop) => (
            <StopMarker key={stop.stopId} stop={stop} />
          ))}
          {buses.map((bus) => (
            <BusMarker key={bus.vehicleId} bus={bus} />
          ))}
          {!loading && lastChecked !== null && buses.length === 0 && matchedVehicles === 0 ? (
            <Marker
              coordinate={DEFAULT_BUS_LOCATION}
              title="T561 · default location"
              description="This is a configured fallback, not a live bus position."
              anchor={{ x: 0.5, y: 0.96 }}
            >
              <T561BusIcon muted />
              <Callout>
                <View style={markerStyles.callout}>
                  <Text style={markerStyles.calloutTitle}>T561 default location</Text>
                  <Text style={markerStyles.calloutText}>3.041499, 101.704916</Text>
                  <Text style={markerStyles.calloutText}>Not a live GPS position</Text>
                </View>
              </Callout>
            </Marker>
          ) : null}
        </MapView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Center map on the T561 bus"
          onPress={recenter}
          style={({ pressed }) => [styles.recenterButton, pressed && styles.pressed]}
        >
          <Text style={styles.recenterText}>Center bus</Text>
        </Pressable>
      </View>

      <View style={styles.panel}>
        <View style={styles.statusRow}>
          {loading ? (
            <ActivityIndicator color={colors.accent} size="small" />
          ) : (
            <View style={[styles.statusDot, error ? styles.errorDot : null]} />
          )}
          <Text style={styles.statusText}>{statusMessage}</Text>
        </View>
        <Text style={styles.updatedText}>
          {lastChecked
            ? `Last checked ${formatTime(lastChecked)} · refreshes every 30 seconds`
            : 'Live positions refresh every 30 seconds while this app is open.'}
        </Text>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {stopsError ? (
          <Text style={styles.errorText}>Bus stops could not be loaded: {stopsError}</Text>
        ) : (
          <Text style={styles.stopsText}>
            {stops.length > 0 ? `${stops.length} T561 bus stops shown on the map` : 'Loading T561 bus stops…'}
          </Text>
        )}
        <View style={styles.alertRow}>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Checkpoint alert</Text>
            <Text style={styles.alertDescription}>
              Notify when T561 passes 32 Avenue toward Perumahan BS 9. Keep the app open.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Enable T561 checkpoint alert"
            value={checkpointAlertsEnabled}
            onValueChange={(enabled) => void handleCheckpointAlertToggle(enabled)}
            trackColor={{ false: colors.switchTrackOff, true: colors.switchTrackOn }}
            thumbColor={checkpointAlertsEnabled ? colors.accent : undefined}
          />
        </View>
        {notificationError ? <Text style={styles.errorText}>{notificationError}</Text> : null}
        <View style={styles.alertRow}>
          <View style={styles.alertCopy}>
            <Text style={styles.alertTitle}>Dark mode</Text>
          </View>
          <Switch
            accessibilityLabel="Enable dark mode"
            value={theme === 'dark'}
            onValueChange={handleDarkModeToggle}
            trackColor={{ false: colors.switchTrackOff, true: colors.switchTrackOn }}
            thumbColor={theme === 'dark' ? colors.accent : undefined}
          />
        </View>
        <Text style={styles.attribution}>
          Live bus positions and GTFS stops · Prasarana via data.gov.my
        </Text>
      </View>
      <View style={styles.footer}>
        <Text style={styles.versionText}>Version {packageInfo.version}</Text>
      </View>
    </SafeAreaView>
  );
}

// Map callouts keep a white background in both themes, so these colors stay fixed.
const markerStyles = StyleSheet.create({
  stopMarker: {
    alignItems: 'center',
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  stopDot: {
    backgroundColor: '#2878E5',
    borderColor: '#FFFFFF',
    borderRadius: 7,
    borderWidth: 2,
    height: 14,
    width: 14,
  },
  callout: {
    minWidth: 170,
    padding: 4,
  },
  calloutTitle: {
    color: '#172D27',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  calloutText: {
    color: '#425B53',
    fontSize: 12,
  },
});

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    // SafeAreaView only applies insets on iOS, so clear the Android status bar here.
    paddingTop: Platform.OS === 'android' ? (NativeStatusBar.currentHeight ?? 24) : 0,
  },
  footer: {
    alignItems: 'center',
    paddingBottom: 8,
    paddingTop: 4,
  },
  versionText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  eyebrow: {
    color: colors.eyebrow,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 3,
  },
  routeBadge: {
    alignItems: 'center',
    backgroundColor: '#147D64',
    borderRadius: 12,
    justifyContent: 'center',
    minWidth: 62,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  routeBadgeText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  mapFrame: {
    flex: 1,
    marginHorizontal: 12,
    overflow: 'hidden',
    borderRadius: 20,
  },
  map: {
    flex: 1,
  },
  recenterButton: {
    backgroundColor: colors.button,
    borderRadius: 18,
    bottom: 16,
    elevation: 3,
    paddingHorizontal: 15,
    paddingVertical: 10,
    position: 'absolute',
    right: 14,
    shadowColor: '#10241F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
  },
  recenterText: {
    color: colors.buttonText,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    marginTop: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
  },
  statusDot: {
    backgroundColor: '#20A778',
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  errorDot: {
    backgroundColor: '#D47B27',
  },
  statusText: {
    color: colors.text,
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  updatedText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 8,
  },
  stopsText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 8,
  },
  alertRow: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
  },
  alertCopy: {
    flex: 1,
  },
  alertTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  alertDescription: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 3,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginTop: 8,
  },
  attribution: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 14,
    paddingTop: 12,
  },
});

const themedStyles: Record<ThemeName, ReturnType<typeof createStyles>> = {
  light: createStyles(themeColors.light),
  dark: createStyles(themeColors.dark),
};
