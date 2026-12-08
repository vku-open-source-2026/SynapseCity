// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { API_BASE, ApiError } from '../api/client';
import { cityApi } from '../api/city';
import type { Coordinates, CreateIncidentInput, PublicIncident, Severity } from '../api/types';

export interface ReportFields {
  title: string;
  description: string;
  address: string;
  category: string;
  severity: Severity;
  coordinates?: Coordinates;
}
interface Attempt {
  key: string;
  body: CreateIncidentInput;
  startedAt: number;
}
type Receipt = Pick<PublicIncident, 'id' | 'title' | 'incident_number' | 'incident_code' | 'status'>;

export interface ReportDraft {
  fields: ReportFields;
  updatedAt: number;
  attempt?: Attempt;
  receipt?: Receipt;
}

export const emptyReport: ReportFields = {
  title: '', description: '', address: '', category: 'damage', severity: 'medium',
};

const storageKey = `synapsecity.report-drafts.v1:${API_BASE}`;
const maxDrafts = 20;
// The service's process-local replay window is 24 hours.
const attemptWindow = 24 * 60 * 60_000;
let queue: Promise<unknown> = Promise.resolve();
const submitting = new Set<string>();

export function reportScope(assetCode?: string) {
  return assetCode ? `asset:${assetCode.trim()}` : 'general';
}

export function retryAvailable(draft: ReportDraft, now = Date.now()) {
  if (!draft.attempt) return true;
  const age = now - draft.attempt.startedAt;
  return age >= 0 && age < attemptWindow;
}

async function read(): Promise<Record<string, ReportDraft>> {
  const value = await AsyncStorage.getItem(storageKey);
  if (!value) return {};
  const parsed = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Không đọc được bản nháp đã lưu.');
  }
  return parsed;
}

export function loadReportDrafts() {
  return queue.then(read);
}

function update(scope: string, change: (current?: ReportDraft) => ReportDraft | undefined) {
  const operation = queue.then(async () => {
    const all = await read();
    const draft = change(all[scope]);
    if (draft) {
      if (!all[scope] && Object.keys(all).length >= maxDrafts) {
        throw new Error('Thiết bị đã lưu 20 báo cáo. Hãy xóa một bản lưu trước khi tạo thêm.');
      }
      all[scope] = draft;
    } else {
      delete all[scope];
    }
    await AsyncStorage.setItem(storageKey, JSON.stringify(all));
    return all;
  });
  queue = operation.catch(() => undefined);
  return operation;
}

export function saveReportDraft(scope: string, fields: ReportFields) {
  return update(scope, (current) => current?.attempt || current?.receipt ? current : { fields, updatedAt: Date.now() });
}

export function discardReportDraft(scope: string) {
  if (submitting.has(scope)) return Promise.reject(new Error('Máy chủ đang xử lý báo cáo.'));
  return update(scope, () => undefined);
}

export async function submitReportDraft(scope: string, body: CreateIncidentInput) {
  if (submitting.has(scope)) throw new Error('Máy chủ đang xử lý báo cáo.');
  submitting.add(scope);
  try {
    let firstAttempt = false;
    const drafts = await update(scope, (draft) => {
      if (!draft || draft.receipt) throw new Error('Không tìm thấy bản nháp chưa gửi.');
      if (!retryAvailable(draft)) throw new Error('Đã hết thời gian gửi lại. Kiểm tra mục Sự cố trước khi tạo báo cáo mới.');
      firstAttempt = !draft.attempt;
      return { ...draft, attempt: draft.attempt ?? { key: randomUUID(), body, startedAt: Date.now() } };
    });
    const attempt = drafts[scope].attempt!;
    let response: PublicIncident;
    try {
      response = await cityApi.createPublicIncident(attempt.body, { idempotencyKey: attempt.key });
    } catch (error) {
      // Keep the original attempt after an ambiguous result. A definitive
      // pre-write rejection of the first request permits editing the draft.
      if (firstAttempt && error instanceof ApiError && [400, 401, 403, 404, 413, 422, 429].includes(error.status)) {
        await update(scope, (draft) => draft && { ...draft, attempt: undefined });
      }
      throw error;
    }
    if (typeof response?.id !== 'string' || !response.id || typeof response.status !== 'string') {
      throw new Error('Máy chủ chưa trả về mã xác nhận hợp lệ.');
    }
    const receipt: Receipt = {
      id: response.id, title: response.title, status: response.status,
      incident_number: response.incident_number, incident_code: response.incident_code,
    };
    try {
      await update(scope, () => ({ fields: emptyReport, receipt, updatedAt: Date.now() }));
      return { receipt, saved: true };
    } catch {
      // The server already confirmed this request. The durable attempt remains
      // available for an idempotent retry if persisting the receipt failed.
      return { receipt, saved: false };
    }
  } finally {
    submitting.delete(scope);
  }
}
