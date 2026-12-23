// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
/* eslint-disable react-refresh/only-export-components -- TanStack Router route modules export Route alongside their page component. */
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { publicApi } from '../../api/public';
import type { Incident } from '../../types/incident';
import { resolvePublicScreening } from '../../lib/publicIncidentScreening';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import { IncidentWorkflowInfo } from '../../components/incidents/IncidentWorkflowInfo';
import {
    Loader2,
    CheckCircle2,
    Clock,
    Wrench,
    Sparkles,
    ShieldCheck,
    UserCheck,
    Archive,
    XCircle,
    MapPin,
    RefreshCw,
    PlusCircle,
    MessageSquare,
    AlertTriangle,
} from 'lucide-react';
import { Button } from '../../components/ui/button';

export const Route = createFileRoute('/public/incidents/$incidentId')({
    component: IncidentStatusPage,
});

interface WorkflowStage {
    key: string;
    label: string;
    shortLabel: string;
    description: string;
    icon: typeof Clock;
}

const STANDARD_STAGES: WorkflowStage[] = [
    {
        key: 'unverified',
        label: 'Chưa kiểm tra',
        shortLabel: '1. Chưa kiểm tra',
        description: 'Ticket mới tiếp nhận, chờ SynapseFlow AI sàng lọc spam & cán bộ xác nhận.',
        icon: Sparkles,
    },
    {
        key: 'acknowledged',
        label: 'Đã tiếp nhận',
        shortLabel: '2. Tiếp nhận',
        description: 'Sự cố hợp lệ đã được xác nhận và đưa vào hàng đợi điều phối.',
        icon: ShieldCheck,
    },
    {
        key: 'assigned',
        label: 'Đã phân công',
        shortLabel: '3. Phân công',
        description: 'Đã giao kỹ thuật viên / đơn vị hạ tầng phụ trách.',
        icon: UserCheck,
    },
    {
        key: 'investigating',
        label: 'Đang xử lý',
        shortLabel: '4. Đang xử lý',
        description: 'Đội kỹ thuật đang kiểm tra hiện trường và khắc phục.',
        icon: Wrench,
    },
    {
        key: 'resolved',
        label: 'Đã khắc phục',
        shortLabel: '5. Khắc phục',
        description: 'Sự cố đã được xử lý xong, chờ nghiệm thu đóng hồ sơ.',
        icon: CheckCircle2,
    },
    {
        key: 'closed',
        label: 'Đã đóng',
        shortLabel: '6. Đã đóng',
        description: 'Ticket hoàn tất và lưu trữ công khai.',
        icon: Archive,
    },
];

function resolveIncidentStage(incident: Incident): {
    stageKey: string;
    stageIndex: number;
    isRejected: boolean;
    label: string;
    toneClass: string;
    progressPct: number;
} {
    const status = String(incident.status || 'reported').toLowerCase();
    const ai = String(incident.ai_verification_status || '').toLowerCase();
    const isRejected =
        status === 'rejected' ||
        ai === 'rejected' ||
        incident.resolution_type === 'not_an_issue';

    if (isRejected) {
        return {
            stageKey: 'rejected',
            stageIndex: 0,
            isRejected: true,
            label: 'Đã từ chối (Spam / Không hợp lệ)',
            toneClass: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300',
            progressPct: 100,
        };
    }
    if (status === 'closed') {
        return {
            stageKey: 'closed',
            stageIndex: 5,
            isRejected: false,
            label: 'Đã đóng',
            toneClass: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
            progressPct: 100,
        };
    }
    if (status === 'resolved') {
        return {
            stageKey: 'resolved',
            stageIndex: 4,
            isRejected: false,
            label: 'Đã khắc phục',
            toneClass: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300',
            progressPct: 84,
        };
    }
    if (['investigating', 'in_progress', 'waiting_approval'].includes(status)) {
        return {
            stageKey: 'investigating',
            stageIndex: 3,
            isRejected: false,
            label: 'Đang xử lý',
            toneClass: 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900 dark:bg-purple-950/50 dark:text-purple-300',
            progressPct: 68,
        };
    }
    if (status === 'assigned') {
        return {
            stageKey: 'assigned',
            stageIndex: 2,
            isRejected: false,
            label: 'Đã phân công',
            toneClass: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300',
            progressPct: 50,
        };
    }
    if (status === 'acknowledged' || ai === 'verified') {
        return {
            stageKey: 'acknowledged',
            stageIndex: 1,
            isRejected: false,
            label: 'Đã tiếp nhận',
            toneClass: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300',
            progressPct: 34,
        };
    }
    return {
        stageKey: 'unverified',
        stageIndex: 0,
        isRejected: false,
        label: 'Chưa kiểm tra',
        toneClass: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
        progressPct: 16,
    };
}

function severityMeta(severity?: string) {
    switch (String(severity || 'medium').toLowerCase()) {
        case 'critical':
            return { label: 'Khẩn cấp', cls: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' };
        case 'high':
            return { label: 'Cao', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300' };
        case 'low':
            return { label: 'Thấp', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' };
        default:
            return { label: 'Trung bình', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' };
    }
}

function formatDate(value?: string) {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleString('vi-VN');
}

function IncidentStatusPage() {
    const { incidentId } = Route.useParams();
    const [incident, setIncident] = useState<Incident | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadIncident = async (silent = false) => {
        if (silent) setRefreshing(true);
        else setLoading(true);
        try {
            const data = await publicApi.getPublicIncident(incidentId);
            setIncident(data);
        } catch (error) {
            console.error('Failed to fetch incident', error);
            if (!silent) setIncident(null);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        let cancelled = false;
        publicApi
            .getPublicIncident(incidentId)
            .then((data) => {
                if (!cancelled) setIncident(data);
            })
            .catch((error) => {
                console.error('Failed to fetch incident', error);
                if (!cancelled) setIncident(null);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [incidentId]);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
                <Header />
                <div className="flex min-h-[60vh] items-center justify-center pt-24">
                    <div className="flex items-center gap-3 text-sm text-slate-500">
                        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
                        Đang tải trạng thái ticket…
                    </div>
                </div>
                <Footer />
            </div>
        );
    }

    if (!incident) {
        return (
            <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
                <Header />
                <main className="mx-auto max-w-lg px-4 pt-32 pb-20 text-center">
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
                        <h1 className="mt-4 text-xl font-bold">Không tìm thấy báo cáo</h1>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            Vui lòng kiểm tra lại mã báo cáo hoặc ID sự cố.
                        </p>
                        <div className="mt-6 flex justify-center gap-3">
                            <Link
                                to="/public/report"
                                className="inline-flex items-center gap-2 rounded-full bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
                            >
                                <PlusCircle className="h-4 w-4" />
                                Báo sự cố mới
                            </Link>
                        </div>
                    </div>
                </main>
                <Footer />
            </div>
        );
    }

    const stage = resolveIncidentStage(incident);
    const sev = severityMeta(incident.severity);
    const code = incident.incident_number || incident.incident_code || incident.id.substring(0, 8);
    const terminalStatus = ['closed', 'resolved', 'verified', 'rejected', 'cancelled', 'merged'].includes(String(incident.status || '').toLowerCase());
    const aiStatus = resolvePublicScreening(incident.status, incident.ai_verification_status, stage.stageKey);
    const confidencePct =
        typeof incident.ai_confidence_score === 'number'
            ? Math.round(incident.ai_confidence_score * 100)
            : null;

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            <Header />

            <main className="mx-auto max-w-5xl space-y-6 px-4 pt-28 pb-16 sm:px-6 lg:px-8">
                {/* Ticket Header Hero */}
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    #{code}
                                </span>
                                <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${stage.toneClass}`}>
                                    {stage.isRejected ? <XCircle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                                    {stage.label}
                                </span>
                                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${sev.cls}`}>
                                    Mức độ: {sev.label}
                                </span>
                            </div>
                            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                                {incident.title}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Báo cáo lúc {formatDate(incident.reported_at || incident.created_at)} · Cập nhật {formatDate(incident.updated_at)}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <IncidentWorkflowInfo
                                currentStatus={incident.status}
                                aiVerificationStatus={incident.ai_verification_status}
                                resolutionType={incident.resolution_type}
                                resolutionNotes={incident.resolution_notes}
                            />
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void loadIncident(true)}
                                disabled={refreshing}
                                className="gap-1.5"
                            >
                                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                                Làm mới
                            </Button>
                            <Link
                                to="/public/report"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                            >
                                <PlusCircle className="h-4 w-4" />
                                Báo cáo mới
                            </Link>
                        </div>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-6">
                        <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                            <span>
                                {stage.isRejected
                                    ? 'Ticket đã kết thúc ở nhánh Từ chối'
                                    : `Tiến độ xử lý: Bước ${stage.stageIndex + 1} / ${STANDARD_STAGES.length}`}
                            </span>
                            <span className="tabular-nums">{stage.progressPct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                    stage.isRejected ? 'bg-red-500' : 'bg-gradient-to-r from-amber-500 via-teal-500 to-emerald-500'
                                }`}
                                style={{ width: `${stage.progressPct}%` }}
                            />
                        </div>
                    </div>

                    {/* 6-Stage Stepper */}
                    {stage.isRejected ? (
                        <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
                            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                            <div>
                                <p className="text-sm font-semibold text-red-800 dark:text-red-200">
                                    Ticket đã bị từ chối trong quá trình kiểm duyệt
                                </p>
                                <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                                    {incident.ai_verification_reason ||
                                        incident.resolution_notes ||
                                        'Báo cáo được đánh dấu là spam hoặc không đủ cơ sở xử lý.'}
                                </p>
                            </div>
                        </div>
                    ) : (
                        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                            {STANDARD_STAGES.map((step, idx) => {
                                const Icon = step.icon;
                                const isDone = idx < stage.stageIndex;
                                const isCurrent = idx === stage.stageIndex;
                                return (
                                    <li
                                        key={step.key}
                                        className={`rounded-xl border p-3.5 transition ${
                                            isCurrent
                                                ? 'border-teal-500 bg-teal-50/70 ring-2 ring-teal-500/20 dark:border-teal-500 dark:bg-teal-950/40'
                                                : isDone
                                                  ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30'
                                                  : 'border-slate-200 bg-slate-50/60 opacity-65 dark:border-slate-800 dark:bg-slate-950/40'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                                                    isCurrent
                                                        ? 'bg-teal-600 text-white'
                                                        : isDone
                                                          ? 'bg-emerald-600 text-white'
                                                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                                }`}
                                            >
                                                {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                                            </span>
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                                Bước {idx + 1}
                                            </span>
                                        </div>
                                        <p
                                            className={`mt-2.5 text-xs font-semibold ${
                                                isCurrent
                                                    ? 'text-teal-800 dark:text-teal-200'
                                                    : isDone
                                                      ? 'text-emerald-800 dark:text-emerald-200'
                                                      : 'text-slate-600 dark:text-slate-400'
                                            }`}
                                        >
                                            {step.label}
                                        </p>
                                        <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                                            {step.description}
                                        </p>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </section>

                {/* SynapseFlow + Decision Engine Screening Banner */}
                <section
                    className={`rounded-2xl border p-5 shadow-sm ${
                        terminalStatus || aiStatus === 'unavailable'
                            ? 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/40'
                            : aiStatus === 'suggested_reject'
                            ? 'border-rose-200 bg-rose-50/80 dark:border-rose-900 dark:bg-rose-950/30'
                            : aiStatus === 'suggested_approve' || aiStatus === 'verified'
                              ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30'
                              : 'border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30'
                    }`}
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-xs dark:bg-slate-900">
                                <Sparkles
                                    className={`h-5 w-5 ${
                                        terminalStatus || aiStatus === 'unavailable'
                                            ? 'text-slate-500'
                                            : aiStatus === 'suggested_reject'
                                            ? 'text-rose-600'
                                            : aiStatus === 'suggested_approve' || aiStatus === 'verified'
                                              ? 'text-emerald-600'
                                              : 'text-amber-600'
                                    }`}
                                />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {aiStatus === 'unavailable'
                                            ? 'Không có dữ liệu sàng lọc'
                                            : aiStatus === 'suggested_approve'
                                            ? 'Synapse Decision Engine: Đề xuất Duyệt (Hợp lệ)'
                                            : aiStatus === 'suggested_reject'
                                              ? 'Synapse Decision Engine: Đề xuất Từ chối (Nghi ngờ Spam)'
                                              : aiStatus === 'verified'
                                                ? 'Đã kiểm tra & xác nhận hợp lệ'
                                                : aiStatus === 'rejected'
                                                  ? 'Đã bị từ chối'
                                                  : 'Chờ SynapseFlow Cron + Synapse Decision Engine kiểm tra'}
                                    </h2>
                                    {!terminalStatus && aiStatus !== 'unavailable' && confidencePct !== null && (
                                        <span className="rounded-full bg-white/90 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                                            Tin cậy: {confidencePct}%
                                        </span>
                                    )}
                                </div>
                                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                    {incident.ai_verification_reason ||
                                        (aiStatus === 'pending'
                                            ? 'Hệ thống SynapseFlow sẽ tự động quét ticket trong hàng đợi Chưa kiểm tra bằng Synapse Decision Engine để gợi ý duyệt hoặc loại bỏ spam trước khi cán bộ tiếp nhận.'
                                            : 'Không có ghi chú sàng lọc.')}
                                </p>
                            </div>
                        </div>
                        {incident.ai_triaged_at && (
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Sàng lọc lúc {formatDate(incident.ai_triaged_at)}
                            </span>
                        )}
                    </div>
                </section>

                {/* Two-column Ticket Details */}
                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="space-y-6 lg:col-span-2">
                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                Chi tiết sự cố
                            </h2>
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">
                                {incident.description || 'Không có mô tả thêm.'}
                            </p>

                            {incident.location?.address && (
                                <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950">
                                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                                    <div className="text-sm">
                                        <p className="font-medium text-slate-800 dark:text-slate-200">
                                            {incident.location.address}
                                        </p>
                                        {incident.location.coordinates && (
                                            <p className="mt-0.5 font-mono text-xs text-slate-500">
                                                {incident.location.coordinates.latitude.toFixed(5)},{' '}
                                                {incident.location.coordinates.longitude.toFixed(5)}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {incident.resolution_notes && (
                                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                                        Kết luận xử lý
                                    </h3>
                                    <p className="mt-1 text-sm text-emerald-900 dark:text-emerald-100">
                                        {incident.resolution_notes}
                                    </p>
                                </div>
                            )}
                        </section>

                        {incident.photos && incident.photos.length > 0 && (
                            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    Hình ảnh hiện trường ({incident.photos.length})
                                </h2>
                                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {incident.photos.map((url, i) => (
                                        <a
                                            key={i}
                                            href={url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                                        >
                                            <img
                                                src={url}
                                                alt={`Ảnh sự cố ${i + 1}`}
                                                className="h-36 w-full object-cover transition hover:scale-105"
                                            />
                                        </a>
                                    ))}
                                </div>
                            </section>
                        )}

                        {incident.comments && incident.comments.length > 0 && (
                            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                                    <MessageSquare className="h-4 w-4 text-teal-600" />
                                    Cập nhật công khai ({incident.comments.length})
                                </h2>
                                <ul className="mt-4 space-y-3">
                                    {incident.comments.map((c) => (
                                        <li
                                            key={c.id}
                                            className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
                                        >
                                            <div className="flex items-center justify-between text-xs text-slate-500">
                                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                                    {c.user_name || 'Cán bộ vận hành'}
                                                </span>
                                                <span>{formatDate(c.posted_at || c.created_at)}</span>
                                            </div>
                                            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
                                                {c.comment}
                                            </p>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>

                    <aside className="space-y-6">
                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                                Dấu thời gian Ticket
                            </h2>
                            <dl className="mt-4 space-y-3 text-sm">
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500">Danh mục</dt>
                                    <dd className="font-medium capitalize">{incident.category || 'other'}</dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500">Gửi báo cáo</dt>
                                    <dd className="font-medium">{formatDate(incident.reported_at || incident.created_at)}</dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500">AI sàng lọc</dt>
                                    <dd className="font-medium">
                                        {incident.ai_triaged_at || aiStatus === 'pending'
                                            ? formatDate(incident.ai_triaged_at)
                                            : 'Không có dữ liệu'}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500">Tiếp nhận</dt>
                                    <dd className="font-medium">{formatDate(incident.acknowledged_at || incident.ai_verified_at)}</dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500">Khắc phục</dt>
                                    <dd className="font-medium">{formatDate(incident.resolved_at)}</dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-slate-500">Đóng ticket</dt>
                                    <dd className="font-medium">{formatDate(incident.closed_at)}</dd>
                                </div>
                            </dl>
                        </section>
                    </aside>
                </div>
            </main>

            <Footer />
        </div>
    );
}
