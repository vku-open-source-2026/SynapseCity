// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { Linking } from 'react-native';
import { PageHeader } from './PageHeader';
import { PrimaryButton, Screen } from './ui';

export function PreviewLink({ title, label, url, onBack }: {
  title: string; label: string; url: string; onBack: () => void;
}) {
  return (
    <Screen>
      <PageHeader title={title} subtitle="Bản xem trước chỉ đọc" onBack={onBack} />
      <PrimaryButton label={label} icon="open-outline" onPress={() => void Linking.openURL(url)} />
    </Screen>
  );
}
