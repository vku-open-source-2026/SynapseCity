// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCachedAsset } from '../hooks/useCachedAssets';
import type { useConnection } from '../hooks/useConnection';
import { assetCoordinates } from '../lib/geo';
import { discardReportDraft, emptyReport, loadReportDrafts, reportScope, retryAvailable,
  saveReportDraft, submitReportDraft, type ReportDraft, type ReportFields } from '../lib/reportDrafts';
import { ApiError, errorMessage } from '../api/client';
import type { CreateIncidentInput, Severity } from '../api/types';
import type { AppRoute } from '../lib/deepLink';
import { categoryLabel, colors, incidentStatusLabel, severityMeta } from '../lib/format';
import type { AppLocation } from '../hooks/useLocation';
import {
  Card,
  Chip,
  ErrorNotice,
  PrimaryButton,
  Screen,
  SectionHeader,
  TextField,
} from '../components/ui';
import { PageHeader } from '../components/PageHeader';

const categories = ['damage', 'malfunction', 'safety_hazard', 'vandalism', 'other'];
const severities: Severity[] = ['low', 'medium', 'high', 'critical'];

interface ReportScreenProps {
  location: AppLocation;
  navigate: (route: AppRoute) => void;
  onBack: () => void;
  initialAssetCode?: string;
  connection: ReturnType<typeof useConnection>;
}

export function ReportScreen({ location, navigate, onBack, initialAssetCode, connection }: ReportScreenProps) {
  const scope = reportScope(initialAssetCode);
  const { data: asset } = useCachedAsset(initialAssetCode ?? null, connection);
  const [reports, setReports] = useState<Record<string, ReportDraft>>({});
  const [fields, setFields] = useState(emptyReport);
  const latest = useRef(emptyReport);
  const busy = useRef(false);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [webVerification, setWebVerification] = useState(false);
  const [confirmed, setConfirmed] = useState<ReportDraft['receipt']>();
  const draft = reports[scope];
  const created = confirmed ?? draft?.receipt;
  const locked = submitting || Boolean(draft?.attempt);
  const canRetry = !draft || retryAvailable(draft);

  useEffect(() => {
    let active = true;
    void loadReportDrafts().then((all) => {
      if (!active) return;
      setReports(all);
      latest.current = all[scope]?.fields ?? emptyReport;
      setFields(latest.current);
    }).catch(() => {
      if (active) setUnavailable(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [scope]);

  const edit = (patch: Partial<ReportFields>) => {
    if (locked || busy.current || unavailable) return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setFields(next);
    setSaving(true);
    void saveReportDraft(scope, next).then(setReports).then(() => setStorageError(null))
      .catch((failure: Error) => setStorageError(failure.message))
      .finally(() => { if (latest.current === next) setSaving(false); });
  };

  const discard = async () => {
    try {
      setReports(await discardReportDraft(scope));
      setConfirmed(undefined);
      latest.current = emptyReport;
      setFields(emptyReport);
      setError(null);
      setStorageError(null);
      setWebVerification(false);
    } catch (failure) {
      setStorageError(errorMessage(failure));
    }
  };

  const submit = async (body: CreateIncidentInput) => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    setError(null);
    setWebVerification(false);
    try {
      if (!draft?.attempt) await saveReportDraft(scope, latest.current);
      const result = await submitReportDraft(scope, body);
      setConfirmed(result.receipt);
      if (!result.saved) setStorageError('Máy chủ đã xác nhận. Không lưu được mã xác nhận trên thiết bị.');
    } catch (failure) {
      if (failure instanceof ApiError && failure.code.startsWith('turnstile')) {
        setWebVerification(true);
        setError('Máy chủ yêu cầu xác minh trên trang web. Bản nháp vẫn được lưu trên thiết bị.');
      } else {
        setError(errorMessage(failure));
      }
    } finally {
      try {
        setReports(await loadReportDrafts());
      } catch {
        setStorageError('Không đọc được trạng thái đã lưu. Mở lại biểu mẫu trước khi thử gửi lại.');
        setUnavailable(true);
      }
      busy.current = false;
      setSubmitting(false);
    }
  };

  const confirm = () => {
    if (connection.offline || !canRetry || busy.current) return;
    const entry = latest.current;
    const coordinates = entry.coordinates ?? (asset ? assetCoordinates(asset) : null);
    const address = entry.address.trim() || asset?.location?.address || (coordinates ? 'Vị trí đã chọn' : '');
    const validation = entry.title.trim().length < 5 ? 'Tiêu đề cần ít nhất 5 ký tự.'
      : entry.description.trim().length < 10 ? 'Mô tả cần ít nhất 10 ký tự.'
        : !address ? 'Nhập địa chỉ hoặc chọn vị trí GPS.' : null;
    if (validation && !draft?.attempt) {
      setError(validation);
      return;
    }
    const body: CreateIncidentInput = draft?.attempt?.body ?? {
      title: entry.title.trim(),
      description: entry.description.trim(),
      category: entry.category,
      severity: entry.severity,
      ...(initialAssetCode ? { asset_id: asset?.id || initialAssetCode } : {}),
      location: {
        address,
        ...(coordinates ? {
          coordinates,
          geometry: { type: 'Point', coordinates: [coordinates.longitude, coordinates.latitude] },
        } : {}),
      },
    };
    Keyboard.dismiss();
    Alert.alert(draft?.attempt ? 'Thử gửi lại báo cáo?' : 'Xác nhận gửi báo cáo',
      `${body.title}\n${body.location?.address ?? ''}`,
      [{ text: 'Quay lại', style: 'cancel' }, { text: 'Gửi', onPress: () => void submit(body) }]);
  };

  if (loading || unavailable) {
    return (
      <Screen>
        <PageHeader title="Báo sự cố hạ tầng" onBack={onBack} />
        {loading ? <Text style={styles.locationText}>Đang đọc bản nháp…</Text>
          : <ErrorNotice message={storageError ?? 'Không đọc được bản nháp trên thiết bị.'} />}
      </Screen>
    );
  }

  if (created) {
    return (
      <Screen>
        <PageHeader eyebrow="ĐÃ GỬI" title="Báo cáo đã được ghi nhận" onBack={onBack} />
        <Card tone="cyan" style={styles.successCard}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={34} color="#FFFFFF" />
          </View>
          <Text style={styles.successTitle}>{created.title}</Text>
          <Text style={styles.successCode}>
            {created.incident_number || created.incident_code || created.id}
          </Text>
          <Text style={styles.successBody}>
            {incidentStatusLabel(created.status)} · Tra cứu bằng mã sự cố
          </Text>
        </Card>
        {storageError ? <ErrorNotice message={storageError} /> : null}
        <PrimaryButton
          label="Xem sự cố vừa gửi"
          icon="open-outline"
          onPress={() =>
            navigate({
              name: 'incident',
              params: { reference: created.incident_number || created.id },
            })
          }
        />
        <PrimaryButton
          label="Gửi báo cáo khác"
          tone="ghost"
          onPress={() => void discard()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="CÔNG DÂN"
        title="Báo sự cố hạ tầng"
        subtitle="Báo sự cố công khai tới đội vận hành SynapseCity"
        onBack={onBack}
      />

      <Card tone={connection.offline || draft?.attempt ? "danger" : "cyan"}>
        <Text style={styles.locationTitle}>
          {connection.offline ? 'Ngoại tuyến · ' : ''}{draft?.attempt ? 'Chưa có xác nhận từ máy chủ' : 'Bản nháp · Chưa gửi'}
        </Text>
        <Text style={styles.locationText} accessibilityLiveRegion="polite">
          {saving ? 'Đang lưu…' : draft ? `Đã lưu ${new Date(draft.updatedAt).toLocaleString('vi-VN')}` : 'Nội dung được lưu trên thiết bị khi bạn nhập.'}
        </Text>
        {!canRetry ? <Text style={styles.locationWarn}>Đã hết thời gian gửi lại. Kiểm tra mục Sự cố trước khi tạo báo cáo mới.</Text> : null}
      </Card>

      {asset ? (
        <Card tone="cyan" style={styles.assetCard}>
          <Ionicons name="cube" size={22} color={colors.cyan} />
          <View style={{ flex: 1 }}>
            <Text style={styles.assetName}>{asset.name}</Text>
            <Text style={styles.assetMeta}>
              {asset.asset_code} · {asset.location?.address || 'Chưa có địa chỉ'}
            </Text>
          </View>
        </Card>
      ) : initialAssetCode ? <Text style={styles.assetMeta}>Tài sản {initialAssetCode}</Text> : null}

      <Card>
        <TextField
          label="Tiêu đề"
          value={fields.title}
          editable={!locked}
          onChangeText={(title) => edit({ title })}
          placeholder="VD: Nắp hố ga bị bật trên đường"
          maxLength={140}
        />
        <TextField
          label="Mô tả"
          value={fields.description}
          editable={!locked}
          onChangeText={(description) => edit({ description })}
          placeholder="Mô tả hiện tượng, mức độ nguy hiểm và vị trí cụ thể…"
          multiline
          maxLength={2000}
        />
        <TextField
          label="Địa chỉ / mốc tham chiếu"
          value={fields.address}
          editable={!locked}
          onChangeText={(address) => edit({ address })}
          placeholder={asset?.location?.address || 'VD: gần ngã tư Nguyễn Tất Thành'}
          maxLength={500}
        />
      </Card>

      <SectionHeader title="Loại sự cố" icon="pricetags" />
      <View style={styles.chips}>
        {categories.map((value) => (
          <Chip
            key={value}
            label={categoryLabel(value)}
            active={fields.category === value}
            onPress={locked ? undefined : () => edit({ category: value })}
          />
        ))}
      </View>

      <SectionHeader title="Mức độ" icon="speedometer" />
      <View style={styles.chips}>
        {severities.map((value) => {
          const meta = severityMeta[value];
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: fields.severity === value, disabled: locked }}
              disabled={locked}
              onPress={() => edit({ severity: value })}
              style={[
                styles.severity,
                { borderColor: fields.severity === value ? meta.color : colors.border },
                fields.severity === value && { backgroundColor: meta.bg },
              ]}
            >
              <View style={[styles.severityDot, { backgroundColor: meta.color }]} />
              <Text style={[styles.severityText, fields.severity === value && { color: meta.color }]}>
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card>
        <Text style={styles.locationTitle}>Vị trí gửi kèm</Text>
        <Text style={styles.locationText}>
          {fields.coordinates ? `${fields.coordinates.latitude.toFixed(5)}, ${fields.coordinates.longitude.toFixed(5)}`
            : asset ? 'Vị trí tài sản hoặc địa chỉ đã nhập' : 'Địa chỉ đã nhập'}
        </Text>
        <PrimaryButton label="Dùng vị trí GPS" tone="ghost" icon="locate" disabled={locked || location.isFallback}
          onPress={() => edit({ coordinates: { latitude: location.latitude, longitude: location.longitude } })} />
        {fields.coordinates && !locked ? (
          <PrimaryButton label="Bỏ vị trí GPS" tone="ghost" onPress={() => edit({ coordinates: undefined })} />
        ) : null}
      </Card>

      {error ? <ErrorNotice message={error} /> : null}
      {storageError ? <ErrorNotice message={storageError} /> : null}
      {webVerification ? (
        <PrimaryButton label="Mở biểu mẫu trên web" tone="ghost" icon="open-outline"
          onPress={() => Linking.openURL(`https://synapsecity.sbs/public/report${initialAssetCode ? '/' + encodeURIComponent(initialAssetCode) : ''}`)} />
      ) : null}
      <PrimaryButton label={draft?.attempt ? 'Xem lại và gửi lại' : 'Xem lại và gửi'} icon="send"
        loading={submitting} disabled={connection.offline || !canRetry} onPress={confirm} />
      {draft ? (
        <PrimaryButton label="Xóa bản nháp" tone="ghost" disabled={submitting} onPress={() =>
          Alert.alert('Xóa bản nháp trên thiết bị?', draft.attempt ? 'Kiểm tra mục Sự cố nếu lần gửi trước chưa có xác nhận.' : '',
            [{ text: 'Giữ bản nháp', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: () => void discard() }])
        } />
      ) : null}
      {Object.entries(reports).filter(([key]) => key !== scope).map(([key, report]) => (
        <PrimaryButton key={key} tone="ghost" icon={report.receipt ? 'receipt-outline' : 'document-outline'}
          label={report.receipt ? `Xác nhận · ${report.receipt.incident_number || report.receipt.id}`
            : `Bản nháp · ${report.fields.title || key.replace(/^asset:/, '')}`}
          onPress={() => navigate({ name: 'report', params: key.startsWith('asset:') ? { assetCode: key.slice(6) } : undefined })} />
      ))}
      <Text style={styles.disclaimer}>
        Báo cáo công khai sẽ hiển thị cho cộng đồng; thông tin liên hệ cá nhân không được gửi kèm.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  assetCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  assetName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  assetMeta: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  severity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  severityDot: { width: 7, height: 7, borderRadius: 4 },
  severityText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  locationTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  locationText: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  locationWarn: { color: colors.amber, fontSize: 10, lineHeight: 15 },
  disclaimer: { color: colors.textDim, fontSize: 9, textAlign: 'center', lineHeight: 14 },
  successCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  successCode: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  successBody: { color: colors.textMuted, fontSize: 11, textAlign: 'center', lineHeight: 17 },
});
