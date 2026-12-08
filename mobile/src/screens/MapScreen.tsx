// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { MapConfig, PublicAsset, PublicIncident } from '../api/types';
import type { AppRoute } from '../lib/deepLink';
import { assetStatusMeta, categoryLabel, colors } from '../lib/format';
import { distanceMeters, formatDistance } from '../lib/geo';
import type { AppLocation } from '../hooks/useLocation';
import type { NearbyAsset } from '../hooks/useCityData';
import { Card, Chip, PrimaryButton, Screen, SectionHeader, TextField } from '../components/ui';
import { PageHeader } from '../components/PageHeader';
import { CityMap } from '../components/CityMap';

interface MapScreenProps {
  location: AppLocation;
  assets: PublicAsset[];
  incidents: PublicIncident[];
  nearby: NearbyAsset[];
  mapConfig?: MapConfig | null;
  offline: boolean;
  hasCatalog: boolean;
  loading: boolean;
  stale: boolean;
  navigate: (route: AppRoute) => void;
}

type Filter = 'all' | 'active' | 'maintenance';

export function MapScreen({
  location,
  assets,
  incidents,
  nearby,
  mapConfig,
  offline,
  hasCatalog,
  loading,
  stale,
  navigate,
}: MapScreenProps) {
  const { height } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('all');
  const [mode, setMode] = useState<'list' | 'nearby' | 'map'>('list');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(20);

  const filteredAssets = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('vi-VN');
    return assets.filter((asset) => {
      const text = `${asset.name} ${asset.asset_code} ${asset.location?.address ?? ''} ${categoryLabel(asset.feature_type)}`;
      return (filter === 'all' || asset.status === filter) && (!needle || text.toLocaleLowerCase('vi-VN').includes(needle));
    });
  }, [assets, filter, search]);

  const filteredNearby = useMemo(() => {
    const codes = new Set(filteredAssets.map((asset) => asset.asset_code));
    return nearby.filter((entry) => codes.has(entry.asset.asset_code));
  }, [filteredAssets, nearby]);

  const outsideCoverage =
    location.latitude < 8 ||
    location.latitude > 24 ||
    location.longitude < 102 ||
    location.longitude > 110.5;
  const mapAssets = useMemo(() => filteredAssets.slice(0, 1000), [filteredAssets]);
  const list = mode === 'nearby'
    ? filteredNearby.map(({ asset, distance }) => ({ asset, distance }))
    : filteredAssets.map((asset) => ({ asset, distance: undefined }));
  const mapIncidents = useMemo(
    () =>
      incidents.filter((incident) => {
        const coords = incident.location?.coordinates;
        if (!coords) return false;
        if (outsideCoverage) {
          return (
            coords.latitude >= 8 &&
            coords.latitude <= 24 &&
            coords.longitude >= 102 &&
            coords.longitude <= 110.5
          );
        }
        return (
          distanceMeters(
            { latitude: location.latitude, longitude: location.longitude },
            coords,
          ) <= 25_000
        );
      }),
    [incidents, location.latitude, location.longitude, outsideCoverage],
  );

  return (
    <Screen scroll>
      <PageHeader title="Hạ tầng đô thị" subtitle="Tài sản công khai của SynapseCity" />
      <View style={styles.actions}>
        <View style={styles.action}>
          <PrimaryButton label="Báo sự cố" icon="megaphone" onPress={() => navigate({ name: 'report' })} />
        </View>
        <View style={styles.action}>
          <PrimaryButton label="Đóng góp dữ liệu" icon="open-outline" tone="ghost"
            onPress={() => Linking.openURL('https://contribution.synapsecity.sbs/')} />
        </View>
      </View>
      <TextField label="Tìm tài sản" placeholder="Tên, mã hoặc địa chỉ" value={search} autoCorrect={false}
        onChangeText={(value) => { setSearch(value); setShown(20); }} />
      <View style={styles.filters}>
        <Chip label="Danh sách" icon="list" active={mode === 'list'} onPress={() => { setMode('list'); setShown(20); }} />
        <Chip label="Gần đây" icon="navigate" active={mode === 'nearby'} onPress={() => { setMode('nearby'); setShown(20); }} />
        <Chip label="Bản đồ" icon="map" active={mode === 'map'} onPress={() => setMode('map')} />
      </View>
      <View style={styles.filters}>
        <Chip
          label="Tất cả"
          icon="layers"
          active={filter === 'all'}
          onPress={() => { setFilter('all'); setShown(20); }}
        />
        <Chip
          label="Hoạt động"
          icon="checkmark-circle"
          active={filter === 'active'}
          onPress={() => { setFilter('active'); setShown(20); }}
        />
        <Chip
          label="Bảo trì"
          icon="construct"
          active={filter === 'maintenance'}
          onPress={() => { setFilter('maintenance'); setShown(20); }}
        />
      </View>

      {mode === 'nearby' && location.isFallback ? (
        <Text style={styles.coverageText}>Khoảng cách tính từ vị trí mặc định tại Đà Nẵng.</Text>
      ) : null}
      {mode === 'map' ? (
        <CityMap
          assets={mapAssets}
          incidents={mapIncidents}
          location={location}
          mapConfig={mapConfig}
          offline={offline}
          height={Math.max(270, Math.min(460, Math.round(height * 0.48)))}
          focusDataOnly={outsideCoverage || Boolean(search.trim())}
          onSelectAsset={(code) => navigate({ name: 'asset', params: { code } })}
          onSelectIncident={(reference) => navigate({ name: 'incident', params: { reference } })}
        />
      ) : null}
      <SectionHeader title={mode === 'nearby' ? 'Gần bạn · 5 km' : 'Tài sản công khai'} icon="cube-outline" />
      {loading && !hasCatalog ? <Text style={styles.empty}>Đang tải danh sách tài sản…</Text> : null}
      {list.slice(0, shown).map((entry) => {
        const status = assetStatusMeta(entry.asset.status);
        return (
          <Pressable
            key={entry.asset.asset_code}
            accessibilityRole="button"
            onPress={() => navigate({ name: 'asset', params: { code: entry.asset.asset_code } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
          >
            <View style={[styles.statusBar, { backgroundColor: status.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={2}>{entry.asset.name}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {entry.asset.asset_code} · {entry.asset.location?.address || 'Chưa có địa chỉ'}
              </Text>
            </View>
            <View style={styles.rowRight}>
              {entry.distance !== undefined ? <Text style={styles.distance}>{formatDistance(entry.distance)}</Text> : null}
              <Text style={[styles.status, { color: status.color }]}>{stale ? 'Đã lưu' : status.label}</Text>
            </View>
          </Pressable>
        );
      })}
      {hasCatalog && list.length === 0 ? (
        <Card>
          <Text style={styles.empty}>{mode === 'nearby' ? 'Không thấy tài sản phù hợp trong 5 km.' : 'Không thấy tài sản phù hợp. Thử đổi bộ lọc hoặc từ khóa.'}</Text>
        </Card>
      ) : null}
      {list.length > shown ? (
        <PrimaryButton label="Xem thêm tài sản" icon="chevron-down" tone="ghost" onPress={() => setShown((count) => count + 20)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  rowRight: { alignItems: 'flex-end', gap: 3, maxWidth: '31%' },
  coverageText: { color: colors.textMuted, fontSize: 11, lineHeight: 17 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
  },
  statusBar: { width: 3, height: 34, borderRadius: 2 },
  rowTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  rowSub: { color: colors.textDim, fontSize: 9, marginTop: 2 },
  distance: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  status: { fontSize: 8, fontWeight: '700' },
  empty: { color: colors.textMuted, fontSize: 11 },
});
