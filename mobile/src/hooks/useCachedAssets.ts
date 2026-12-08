// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useEffect, useState } from 'react';
import { type UseQueryResult } from '@tanstack/react-query';
import type { PublicAsset } from '../api/types';
import { assetView, loadCachedAsset, loadCatalog, saveAssetDetail, saveCatalog } from '../lib/assetSnapshot';
import { usePublicAsset } from './useCityData';
import type { useConnection } from './useConnection';

type Connection = ReturnType<typeof useConnection>;

export function useCachedCatalog(query: UseQueryResult<PublicAsset[]>, connection: Connection) {
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof loadCatalog>>>(null);
  const { data, dataUpdatedAt } = query;
  useEffect(() => {
    let active = true;
    void loadCatalog().then((value) => { if (active) setSaved(value); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (data !== undefined) void saveCatalog(data, dataUpdatedAt);
  }, [data, dataUpdatedAt]);
  return assetView(data, dataUpdatedAt, saved, connection, query.isError || query.isPaused);
}

export function useCachedAsset(code: string | null, connection: Connection) {
  const query = usePublicAsset(code);
  const [saved, setSaved] = useState<{ code: string; snapshot: Awaited<ReturnType<typeof loadCachedAsset>> }>();
  const { data, dataUpdatedAt } = query;
  useEffect(() => {
    if (!code) return;
    let active = true;
    void loadCachedAsset(code).then((snapshot) => { if (active) setSaved({ code, snapshot }); });
    return () => { active = false; };
  }, [code]);
  useEffect(() => {
    if (data && code) void saveAssetDetail(code, data, dataUpdatedAt);
  }, [data, code, dataUpdatedAt]);
  return {
    ...assetView(data, dataUpdatedAt, saved?.code === code ? saved.snapshot : null, connection, query.isError || query.isPaused),
    query,
  };
}
