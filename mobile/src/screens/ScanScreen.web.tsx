// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { PrimaryButton, Screen, TextField } from '../components/ui';
import type { AppRoute } from '../lib/deepLink';

export function ScanScreen({ navigate, onBack }: { navigate: (route: AppRoute) => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  return (
    <Screen>
      <PageHeader title="Tra cứu tài sản" subtitle="Nhập mã tài sản khi quét QR hoặc NFC không khả dụng." onBack={onBack} />
      <TextField label="Mã tài sản" value={code} onChangeText={setCode} autoCapitalize="characters" />
      <PrimaryButton label="Mở hồ sơ tài sản" disabled={!code.trim()}
        onPress={() => navigate({ name: 'asset', params: { code: code.trim() } })} />
    </Screen>
  );
}
