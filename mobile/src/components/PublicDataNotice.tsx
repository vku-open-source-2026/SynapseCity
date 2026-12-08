// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../lib/format';

export function PublicDataNotice({ label, updatedAt, stale, offline, loading, onRefresh }: {
  label: string;
  updatedAt?: number;
  stale: boolean;
  offline: boolean;
  loading: boolean;
  onRefresh: () => void;
}) {
  const status = offline ? 'Ngoại tuyến' : stale ? 'Chưa xác minh dữ liệu hiện tại' : 'Đã cập nhật';
  const date = updatedAt ? new Date(updatedAt).toLocaleString('vi-VN') : undefined;
  return (
    <View style={[styles.row, stale && styles.warning]}>
      <View style={styles.copy} accessibilityLiveRegion="polite">
        <Text style={styles.title}>{label} · {status}</Text>
        <Text style={styles.text}>
          {date ? `Cập nhật lần cuối ${date}` : loading ? 'Đang tải dữ liệu…' : 'Chưa có bản sao trên thiết bị. Hãy kết nối để tải dữ liệu.'}
        </Text>
        {stale && date ? (
          <Text style={styles.text}>Dữ liệu cũ · Thông tin có thể đã thay đổi.</Text>
        ) : null}
      </View>
      <Pressable style={styles.action} accessibilityRole="button" accessibilityLabel={`Làm mới ${label}`} onPress={onRefresh}>
        <Ionicons name="refresh" size={20} color={colors.accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, paddingLeft: 16, paddingVertical: 4, borderBottomWidth: 1, borderColor: colors.border },
  warning: { backgroundColor: '#FFF1DE' },
  copy: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 12, fontWeight: '800' },
  text: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  action: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
