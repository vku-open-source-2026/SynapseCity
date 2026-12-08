// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE } from '../api/client';
import type { PublicAsset } from '../api/types';

interface Snapshot<T> {
  data: T;
  updatedAt: number;
}

const prefix = `synapsecity.public-assets.v1:${API_BASE}`;
const maxAge = 7 * 24 * 60 * 60_000;
// A non-ASCII row must still fit Android's two-megabyte CursorWindow.
const maxChars = 600_000;
type Detail = Snapshot<PublicAsset> & { reference: string };

function current(timestamp: number) {
  const age = Date.now() - timestamp;
  return Number.isSafeInteger(timestamp) && age >= 0 && age <= maxAge;
}

function encode<T>(rows: T[], limit: number, timestamp: number) {
  const records: string[] = [];
  let remaining = maxChars;
  for (const row of rows.slice(0, limit)) {
    const encoded = JSON.stringify(row);
    if (encoded.length + 1 > remaining) continue;
    records.push(encoded);
    remaining -= encoded.length + 1;
  }
  return { value: `{"updatedAt":${timestamp},"data":[${records.join(',')}]}`, count: records.length };
}

async function read<T>(suffix: string): Promise<Snapshot<T[]> | null> {
  try {
    const raw = await AsyncStorage.getItem(`${prefix}:${suffix}`);
    const stored = raw && raw.length <= maxChars + 64 ? JSON.parse(raw) : null;
    return current(stored?.updatedAt) && Array.isArray(stored.data) ? stored : null;
  } catch {
    return null;
  }
}

function matches(entry: PublicAsset, reference: string) {
  return [entry.asset_code, entry.id].some((value) => value?.toLowerCase() === reference);
}

export const loadCatalog = () => read<PublicAsset>('catalog');

export async function loadCachedAsset(code: string): Promise<Snapshot<PublicAsset> | null> {
  const reference = code.trim().replace(/^urn:ngsi-ld:CityAsset:/i, '').toLowerCase();
  const [details, catalog] = await Promise.all([read<Detail>('details'), loadCatalog()]);
  const detail = details?.data.find((entry) => current(entry.updatedAt) &&
    (entry.reference === reference || matches(entry.data, reference)));
  if (detail) return detail;
  const asset = catalog?.data.find((entry) => matches(entry, reference));
  return asset && catalog ? { data: asset, updatedAt: catalog.updatedAt } : null;
}

let catalogWrite = Promise.resolve();
let detailWrite = Promise.resolve();

export function saveCatalog(data: PublicAsset[], timestamp: number) {
  catalogWrite = catalogWrite.then(async () => {
    const previous = await loadCatalog();
    if (previous && previous.updatedAt > timestamp) return;
    const { value, count } = encode(data, 1000, timestamp);
    if (data.length === 0 || count > 0) {
      await AsyncStorage.setItem(`${prefix}:catalog`, value);
    }
  }).catch(() => undefined);
  return catalogWrite;
}

export function saveAssetDetail(code: string, data: PublicAsset, updatedAt: number) {
  detailWrite = detailWrite.then(async () => {
    const saved = (await read<Detail>('details'))?.data ?? [];
    const previous = saved.find((entry) => entry.data.asset_code === data.asset_code);
    if (previous && previous.updatedAt > updatedAt) return;
    const next = [
      { data, updatedAt, reference: code.trim().toLowerCase() },
      ...saved.filter((entry) => entry.data.asset_code !== data.asset_code && current(entry.updatedAt)),
    ];
    await AsyncStorage.setItem(`${prefix}:details`, encode(next, 40, Date.now()).value);
  }).catch(() => undefined);
  return detailWrite;
}

export function assetView<T>(
  live: T | undefined,
  updatedAt: number,
  saved: Snapshot<T> | null,
  connection: { offline: boolean; verifiedAfter: number },
  failed: boolean,
) {
  return {
    data: live ?? saved?.data,
    updatedAt: live === undefined ? saved?.updatedAt : updatedAt,
    stale: live === undefined || connection.offline || failed || updatedAt < connection.verifiedAfter,
  };
}
