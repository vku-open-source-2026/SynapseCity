// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, test, expect, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { publishedAsset } from './fixtures/publicMap';
import { navigateTo, signOut } from './helpers';

describe('Public Map Page', () => {
  beforeEach(async () => {
    signOut();
    await navigateTo('/map');
    // Wait for map to load
    await waitFor(() => {
      expect(document.querySelector('.leaflet-container')).toBeTruthy();
    }, { timeout: 10000 });
  });

  test('should display map component', async () => {
    expect(document.querySelector('.leaflet-container .leaflet-tile-pane')).toBeTruthy();
  });

  test('should display the published asset layer', async () => {
    fireEvent.click(screen.getByTitle(/Filter asset layers|Lọc lớp tài sản/));
    const assetLayer = await screen.findByRole('button', {
      name: /(?:Power Substation|Trạm Điện) 1 (?:asset|tài sản)/i,
    });
    expect(assetLayer).toBeTruthy();
  });

  test('should not expose authenticated geosearch controls to anonymous visitors', async () => {
    // Issue #118: public search controls stay hidden until a public read-only
    // geo endpoint exists; the current controls call authenticated operator APIs.
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(/search address|tìm kiếm địa chỉ/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /nearby search|tìm kiếm xung quanh/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /draw area|vẽ khu vực/i })).toBeNull();
    });
  });

  test('should display map controls', async () => {
    // Check for map mode toggle buttons (markers/heatmap)
    const mapControls = document.querySelectorAll('button[title*="View"], button[title*="Chế độ"], button[title*="Bản đồ"]');
    // At least one control should be visible
    expect(mapControls.length).toBeGreaterThan(0);
  });

  test('should select asset from map', async () => {
    const marker = await waitFor(() => {
      const markers = document.querySelectorAll('.leaflet-marker-icon');
      expect(markers).toHaveLength(1);
      return markers[0];
    });

    fireEvent.click(marker);
    expect(await screen.findByRole('heading', { name: publishedAsset.name })).toBeTruthy();
  });

});
