// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import type { Plugin } from 'vite';

const entitiesPath = '/v1/public/ngsi-ld/v1/entities';

export const publishedAsset = {
  id: 'urn:ngsi-ld:CityAsset:TRA-E2E01',
  type: 'CityAsset',
  assetId: 'TRA-E2E01',
  assetCode: 'TRA-E2E01',
  name: 'Browser test power substation',
  featureCode: 'tram_dien',
  featureType: 'infrastructure',
  status: 'active',
  location: { type: 'Point', coordinates: [108.20623, 16.047079] },
};

/** Serve a published asset through the same HTTP endpoints the browser uses in production. */
export function publicMapFixture(): Plugin {
  return {
    name: 'city-public-map-browser-fixture',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== 'GET') return next();
        const url = new URL(request.url ?? '/', 'http://localhost');

        if (url.pathname === '/v1/map/config') {
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({
            tileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII=',
            attribution: 'Browser test map',
            maxZoom: 20,
            provider: 'fixture',
          }));
          return;
        }

        if (
          url.pathname !== entitiesPath ||
          url.searchParams.get('options') !== 'keyValues' ||
          url.searchParams.get('type') !== publishedAsset.type
        ) return next();

        const offset = Number(url.searchParams.get('offset') ?? 0);
        response.setHeader('Content-Type', 'application/ld+json');
        response.setHeader('NGSILD-Results-Count', '1');
        response.end(JSON.stringify(offset === 0 ? [publishedAsset] : []));
      });
    },
  };
}
