// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { ApiError, request } from './client';
import type { Geometry, MaintenanceSummary, PublicAsset, PublicIncident } from './types';

const path = '/public/ngsi-ld/v1/entities';
const headers = { Accept: 'application/ld+json' };
type EntityType = 'CityAsset' | 'CityIncident';
type Entity = Record<string, unknown>;

function string(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function keyOf(entity: Entity, type: EntityType) {
  return string(entity.id).replace(`urn:ngsi-ld:${type}:`, '');
}

function locationOf(entity: Entity): PublicAsset['location'] {
  const value = entity.location as Geometry | undefined;
  const geometry = value && typeof value.type === 'string' && Array.isArray(value.coordinates) ? value : undefined;
  const point = geometry?.type === 'Point' ? geometry.coordinates : undefined;
  const coordinates = Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])
    ? { longitude: point[0] as number, latitude: point[1] as number } : undefined;
  return { address: string(entity.address), geometry, coordinates };
}

export function toPublicAsset(entity: Entity): PublicAsset {
  const code = string(entity.assetCode, keyOf(entity, 'CityAsset'));
  if (!code) throw new ApiError(502, 'invalid_asset_response');
  return {
    id: string(entity.assetId, code),
    asset_code: code,
    name: string(entity.name, code),
    feature_type: string(entity.featureType, 'infrastructure'),
    feature_code: string(entity.featureCode),
    category: string(entity.category, 'infrastructure'),
    status: string(entity.status, 'unknown'),
    location: locationOf(entity),
    qr_code: string(entity.qrCode) || undefined,
    public_url: string(entity.publicUrl) || undefined,
    nfc_tag_id: string(entity.nfcTagId) || undefined,
  };
}

export function toPublicIncident(entity: Entity): PublicIncident {
  const code = string(entity.incidentCode, keyOf(entity, 'CityIncident'));
  if (!code) throw new ApiError(502, 'invalid_incident_response');
  const severity = entity.severity;
  const reported = string(entity.reportedAt);
  return {
    id: code,
    incident_number: code,
    title: string(entity.title, code),
    description: string(entity.description),
    category: string(entity.category, 'other'),
    severity: severity === 'critical' || severity === 'high' || severity === 'low' ? severity : 'medium',
    status: string(entity.status, 'reported'),
    asset_id: string(entity.refAsset).replace('urn:ngsi-ld:CityAsset:', '') || undefined,
    location: locationOf(entity),
    reported_at: reported,
    created_at: reported,
    updated_at: string(entity.modifiedAt, reported),
    upvotes: 0,
  };
}

export function toMaintenanceSummary(entity: Entity): MaintenanceSummary | null {
  const summary = entity.maintenanceSummary as Entity | undefined;
  if (!summary || typeof summary.workOrderCount !== 'number') return null;
  return {
    asset_code: string(entity.assetCode, keyOf(entity, 'CityAsset')),
    work_order_count: summary.workOrderCount,
    completed_count: Number(summary.completedCount) || 0,
    last_completed_at: string(summary.lastCompletedAt) || null,
    last_maintenance_type: string(summary.lastMaintenanceType) || null,
  };
}

export function getEntity(type: EntityType, reference: string) {
  const urn = reference.trim().replace(`urn:ngsi-ld:${type}:`, '');
  return request<Entity>(`${path}/urn:ngsi-ld:${type}:${encodeURIComponent(urn)}?options=keyValues`, { headers });
}

export async function listEntities(type: EntityType, limit: number, offset = 0) {
  const query = new URLSearchParams({ type, options: 'keyValues', limit: String(limit), offset: String(offset) });
  if (type === 'CityAsset') query.set('include_inactive', 'true');
  let total: number | undefined;
  const rows = await request<unknown>(`${path}?${query}`, {
    headers,
    onHeaders: (responseHeaders) => {
      const count = responseHeaders.get('NGSILD-Results-Count');
      if (count !== null && /^\d+$/.test(count)) total = Number(count);
    },
  });
  if (!Array.isArray(rows) || rows.some((row) => row?.type !== type)) {
    throw new ApiError(502, 'invalid_public_response');
  }
  return { rows: rows as Entity[], total };
}
