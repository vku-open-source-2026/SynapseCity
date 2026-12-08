// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './src/store/auth';
import { parseDeepLink, type AppRoute, type AppRouteName } from './src/lib/deepLink';
import { colors } from './src/lib/format';
import { defaultSettings, loadSettings, saveSettings, type AppSettings } from './src/lib/storage';
import { useConnection } from './src/hooks/useConnection';
import { useCachedCatalog } from './src/hooks/useCachedAssets';
import { useLocation } from './src/hooks/useLocation';
import {
  useCityWidgetSync,
  useNearbyAssets,
  useProductInfo,
  usePublicAssets,
  usePublicIncidents,
} from './src/hooks/useCityData';
import { useCityNotifications } from './src/hooks/useCityNotifications';
import { cityApi } from './src/api/city';
import { HomeScreen } from './src/screens/HomeScreen';
import { MapScreen } from './src/screens/MapScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { ReportScreen } from './src/screens/ReportScreen';
import { AlertsScreen } from './src/screens/AlertsScreen';
import { AccountScreen } from './src/screens/AccountScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AssetDetailScreen } from './src/screens/AssetDetailScreen';
import { IncidentDetailScreen } from './src/screens/IncidentDetailScreen';
import { WidgetHelpScreen } from './src/screens/WidgetHelpScreen';
import { PublicDataNotice } from './src/components/PublicDataNotice';
import { TabBar } from './src/components/TabBar';
import { PreviewLink } from './src/components/PreviewLink';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: 'always',
      refetchOnReconnect: 'always',
    },
  },
});

const startTab = 'map';
const tabRoutes: AppRouteName[] = [startTab, 'home', 'scan', 'alerts', 'account'];

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <AppShell />
        </AuthProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

function AppShell() {
  const { loading: authLoading } = useAuth();
  const queryClientInstance = useQueryClient();
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [tab, setTab] = useState<AppRouteName>(startTab);
  const [stack, setStack] = useState<AppRoute[]>([{ name: startTab }]);
  const connection = useConnection();

  const productQuery = useProductInfo();
  const assetsQuery = usePublicAssets();
  const catalog = useCachedCatalog(assetsQuery, connection);
  const incidentsQuery = usePublicIncidents();
  const mapConfigQuery = useQuery({
    queryKey: ['city', 'map-config'],
    queryFn: cityApi.getMapConfig,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const locationState = useLocation();

  useEffect(() => {
    loadSettings()
      .then(setSettings)
      .finally(() => setSettingsLoading(false));
  }, []);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next).catch(() => undefined);
  }, []);

  const nearby = useNearbyAssets(catalog.data, locationState.location, 5_000);
  const online = !catalog.stale;

  useCityWidgetSync(
    locationState.location,
    assetsQuery.data,
    online,
  );
  const incidents = !connection.offline && !incidentsQuery.isError && incidentsQuery.dataUpdatedAt >= connection.verifiedAfter
    ? incidentsQuery.data : undefined;
  useCityNotifications(incidents, locationState.location, settings);

  const refreshAll = useCallback(() => {
    void queryClientInstance.refetchQueries({
      queryKey: ['city'],
      type: 'active',
      predicate: (query) => !['alerts', 'notifications'].includes(String(query.queryKey[1])),
    }, { cancelRefetch: false });
  }, [queryClientInstance]);

  const readPreviewRoute = useCallback(() => {
    const path = window.location.hash.replace(/^#\/?/, '');
    const tabName = tabRoutes.find((name) => name === path);
    const route = tabName ? { name: tabName } : parseDeepLink(`synapsecity://${path}`);
    const next = route ?? { name: startTab };
    if (tabRoutes.includes(next.name)) {
      setTab(next.name);
      setStack([next]);
    } else {
      setTab(startTab);
      setStack([{ name: startTab }, next]);
    }
  }, []);

  const openPreviewRoute = useCallback((route: AppRoute, replace = false) => {
    const segment = route.name === 'widget-help' ? 'widget' : route.name;
    const value = Object.values(route.params ?? {})[0];
    const hash = `#/${segment}${value ? '/' + encodeURIComponent(value) : ''}`;
    if (replace) window.history.replaceState(null, '', hash);
    else if (window.location.hash !== hash) window.history.pushState({ synapsePreview: true }, '', hash);
    readPreviewRoute();
  }, [readPreviewRoute]);

  const navigate = useCallback((route: AppRoute) => {
    if (Platform.OS === 'web') return openPreviewRoute(route);
    setStack((current) => [...current, route]);
  }, [openPreviewRoute]);

  const goTab = useCallback((route: AppRouteName) => {
    if (Platform.OS === 'web') return openPreviewRoute({ name: route });
    setTab(route);
    setStack([{ name: route }]);
  }, [openPreviewRoute]);

  const goBack = useCallback(() => {
    if (Platform.OS === 'web') {
      if (window.history.state?.synapsePreview) window.history.back();
      else openPreviewRoute({ name: startTab }, true);
      return;
    }
    setStack((current) => {
      if (current.length > 1) return current.slice(0, -1);
      if (tab !== startTab) {
        setTab(startTab);
        return [{ name: startTab }];
      }
      return current;
    });
  }, [tab, openPreviewRoute]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      readPreviewRoute();
      window.addEventListener('popstate', readPreviewRoute);
      window.addEventListener('hashchange', readPreviewRoute);
      return () => {
        window.removeEventListener('popstate', readPreviewRoute);
        window.removeEventListener('hashchange', readPreviewRoute);
      };
    }
    const handleUrl = (url: string | null) => {
      const route = parseDeepLink(url);
      if (route) {
        if (tabRoutes.includes(route.name)) {
          goTab(route.name);
        } else {
          setStack((current) => [...current, route]);
        }
      }
    };
    Linking.getInitialURL().then(handleUrl).catch(() => undefined);
    const subscription = Linking.addEventListener('url', (event) => handleUrl(event.url));
    return () => subscription.remove();
  }, [goTab, readPreviewRoute]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        setStack((current) => current.slice(0, -1));
        return true;
      }
      if (tab !== startTab) {
        setTab(startTab);
        setStack([{ name: startTab }]);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [stack.length, tab]);

  const current: AppRoute = stack[stack.length - 1] ?? { name: startTab };

  if (authLoading || settingsLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.cyan} size="large" />
        <Text style={styles.loadingText}>SynapseCity</Text>
      </View>
    );
  }

  const tabVisible = tabRoutes.includes(current.name);
  const content = (() => {
    switch (current.name) {
      case 'home':
        return (
          <HomeScreen
            location={locationState.location}
            locationState={locationState.state}
            nearby={nearby}
            assets={catalog.data ?? []}
            incidents={incidents ?? []}
            hasCatalog={catalog.data !== undefined}
            online={online}
            productVersion={productQuery.data?.version}
            refreshing={assetsQuery.isFetching || incidentsQuery.isFetching}
            onRefresh={refreshAll}
            navigate={navigate}
            onTab={goTab}
          />
        );
      case 'map':
        return (
          <MapScreen
            location={locationState.location}
            assets={catalog.data ?? []}
            incidents={incidents ?? []}
            nearby={nearby}
            mapConfig={mapConfigQuery.data}
            offline={connection.offline}
            hasCatalog={catalog.data !== undefined}
            loading={assetsQuery.isLoading}
            stale={catalog.stale}
            navigate={navigate}
          />
        );
      case 'scan':
        return <ScanScreen navigate={navigate} onBack={goBack} />;
      case 'report':
        if (Platform.OS === 'web') return <PreviewLink title="Báo sự cố" label="Mở biểu mẫu công khai"
          url={`https://synapsecity.sbs/public/report${current.params?.assetCode ? '/' + encodeURIComponent(current.params.assetCode) : ''}`}
          onBack={goBack} />;
        return (
          <ReportScreen
            key={current.params?.assetCode ?? 'general'}
            connection={connection}
            location={locationState.location}
            navigate={navigate}
            onBack={goBack}
            initialAssetCode={current.params?.assetCode}
          />
        );
      case 'alerts':
        return (
          <AlertsScreen
            incidents={incidents ?? []}
            incidentsError={connection.offline ? 'Cần kết nối để xem sự cố công khai.' : incidentsQuery.error ? 'Không tải được danh sách sự cố công khai.' : null}
            onRetry={refreshAll}
            navigate={navigate}
            onAccount={() => goTab('account')}
          />
        );
      case 'account':
        if (Platform.OS === 'web') return <PreviewLink title="Tài khoản" label="Mở workspace SynapseDX"
          url="https://synapsedx.sbs/workspace?product=city" onBack={goBack} />;
        return (
          <AccountScreen
            navigate={navigate}
            onBack={goBack}
            onLoggedIn={() => {
              queryClientInstance.invalidateQueries({ queryKey: ['city', 'alerts'] });
              queryClientInstance.invalidateQueries({ queryKey: ['city', 'notifications'] });
            }}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            settings={settings}
            onChange={updateSettings}
            location={locationState.location}
            locationState={locationState.state}
            locationMessage={locationState.message}
            onRefreshLocation={() => locationState.refresh(true).catch(() => undefined)}
            online={online}
            productVersion={productQuery.data?.version}
            navigate={navigate}
            onBack={goBack}
          />
        );
      case 'asset':
        return (
          <AssetDetailScreen
            connection={connection}
            code={current.params?.code || ''}
            location={locationState.location}
            navigate={navigate}
            onBack={goBack}
          />
        );
      case 'incident':
        return (
          <IncidentDetailScreen
            reference={current.params?.reference || ''}
            location={locationState.location}
            navigate={navigate}
            onBack={goBack}
          />
        );
      case 'widget-help':
        return (
          <WidgetHelpScreen
            location={locationState.location}
            assets={catalog.data ?? []}
            nearby={nearby}
            onBack={goBack}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <SafeAreaView style={styles.root}>
      {['map', 'home', 'widget-help'].includes(current.name) ? (
        <PublicDataNotice label="Tài sản" {...catalog} offline={connection.offline}
          loading={assetsQuery.isLoading} onRefresh={refreshAll} />
      ) : null}
      <View style={styles.content}>{content}</View>
      {tabVisible ? <TabBar active={tab} onNavigate={goTab} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  loadingText: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: 0.5 },
});
