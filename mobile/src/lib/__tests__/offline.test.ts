// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateIncidentInput, PublicAsset } from '../../api/types';

const values = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
  },
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'c2cdf488-6a08-4056-a012-983ec6c6ae05' }));

const asset: PublicAsset = { id: 'A1', asset_code: 'TRA-01', name: 'Trạm điện', feature_type: 'power_station',
  status: 'active', location: { address: 'Đà Nẵng' } };
const body: CreateIncidentInput = {
  title: 'Đèn đường bị hỏng',
  description: 'Đèn đường không sáng từ tối qua.',
  category: 'damage',
  severity: 'medium',
  location: { address: '12 Lê Duẩn' },
};

beforeEach(() => values.clear());
afterEach(() => vi.unstubAllGlobals());

describe('public assets', () => {
  it('restores visited asset details, handles no cache, and requires a fresh response on reconnect', async () => {
    const { saveAssetDetail, saveCatalog } = await import('../assetSnapshot');
    const time = Date.now() - 5000;
    await saveCatalog([asset], time);
    await saveAssetDetail(asset.asset_code, { ...asset, name: 'Hồ sơ trạm điện' }, time + 1);
    vi.resetModules();
    const { assetView, loadCachedAsset, loadCatalog } = await import('../assetSnapshot');
    const saved = await loadCachedAsset('tra-01');
    expect(saved?.data.name).toBe('Hồ sơ trạm điện');
    expect(await loadCachedAsset('missing')).toBeNull();
    expect((await loadCatalog())?.data).toEqual([asset]);
    const reconnected = { offline: false, verifiedAfter: time + 3000 };
    expect(assetView(undefined, 0, saved, reconnected, false).stale).toBe(true);
    expect(assetView(asset, time + 4000, saved, reconnected, false)).toEqual({
      data: asset, updatedAt: time + 4000, stale: false,
    });
  });

  it('reads sparse NGSI-LD asset pages through the public API', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json([], { headers: { 'NGSILD-Results-Count': '501' } }))
      .mockResolvedValueOnce(Response.json([{
        type: 'CityAsset', id: 'urn:ngsi-ld:CityAsset:TRA-01', assetId: 'A1', name: 'Trạm điện',
        location: { type: 'Point', coordinates: [108.2, 16.1] },
      }]));
    vi.stubGlobal('fetch', fetch);
    const { cityApi } = await import('../../api/city');
    const rows = await cityApi.listAllPublicAssets();
    expect(fetch.mock.calls[1][0]).toContain('offset=500');
    expect(rows[0]).toMatchObject({
      id: 'A1', asset_code: 'TRA-01', location: { coordinates: { longitude: 108.2, latitude: 16.1 } },
    });
  });
});

describe('report drafts', () => {
  it('restores an unsent draft after restart without calling the server', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const { saveReportDraft, emptyReport } = await import('../reportDrafts');
    await saveReportDraft('general', { ...emptyReport, title: body.title });
    vi.resetModules();
    const { loadReportDrafts } = await import('../reportDrafts');
    const draft = (await loadReportDrafts()).general;
    expect(draft.fields.title).toBe(body.title);
    expect(draft.attempt).toBeUndefined();
    expect(draft.receipt).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the same key and payload after a lost response and only records the actual receipt', async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce(Response.json({ id: 'incident-a', incident_number: 'INC-01',
        title: body.title, status: 'reported' }, { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    const { saveReportDraft, submitReportDraft, emptyReport } = await import('../reportDrafts');
    await saveReportDraft('general', { ...emptyReport, title: body.title });
    await expect(submitReportDraft('general', body)).rejects.toThrow();
    vi.resetModules();
    const reloaded = await import('../reportDrafts');
    const draft = (await reloaded.loadReportDrafts()).general;
    expect(draft.receipt).toBeUndefined();
    expect(reloaded.retryAvailable(draft, Date.now() + 25 * 60 * 60_000)).toBe(false);
    const result = await reloaded.submitReportDraft('general', { ...body, title: 'changed title' });
    expect(result.receipt).toMatchObject({ id: 'incident-a', incident_number: 'INC-01', status: 'reported' });
    expect(fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe(fetch.mock.calls[1][1].headers['Idempotency-Key']);
    expect(fetch.mock.calls[0][1].body).toBe(fetch.mock.calls[1][1].body);
    expect((await reloaded.loadReportDrafts()).general.receipt).toEqual(result.receipt);
  });

  it('keeps the form editable after a definitive rejection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(
      { code: 'turnstile_token_required' }, { status: 403 },
    )));
    const { emptyReport, saveReportDraft, submitReportDraft, loadReportDrafts } = await import('../reportDrafts');
    await saveReportDraft('general', { ...emptyReport, title: body.title });
    await expect(submitReportDraft('general', body)).rejects.toMatchObject({ code: 'turnstile_token_required' });
    expect((await loadReportDrafts()).general.attempt).toBeUndefined();
    expect((await loadReportDrafts()).general.receipt).toBeUndefined();
  });
});
