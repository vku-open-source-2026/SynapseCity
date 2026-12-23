// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicApi } from '../api/public';
import { Route } from '../routes/public/incidents.$incidentId';
import type { Incident } from '../types/incident';

vi.mock('@tanstack/react-router', () => ({
    createFileRoute: () => (options: { component: ComponentType }) => ({
        options,
        useParams: () => ({ incidentId: 'synthetic-report' }),
    }),
    Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock('../api/public', () => ({
    publicApi: { getPublicIncident: vi.fn() },
}));
vi.mock('../components/Header', () => ({ default: () => null }));
vi.mock('../components/Footer', () => ({ default: () => null }));
vi.mock('../components/incidents/IncidentWorkflowInfo', () => ({
    IncidentWorkflowInfo: () => null,
}));

const stamp = '2026-12-01T12:00:00Z';
const fixture: Incident = {
    id: 'synthetic-report',
    title: 'Synthetic infrastructure report',
    description: 'Test fixture only',
    severity: 'medium',
    status: 'reported',
    reporter_type: 'citizen',
    upvotes: 0,
    comments: [],
    created_at: stamp,
    updated_at: stamp,
};

const pendingHeading = 'Chờ SynapseFlow Cron + Synapse Decision Engine kiểm tra';
const queueCopy = /Hệ thống SynapseFlow sẽ tự động quét ticket/;

async function show(incident: Partial<Incident>) {
    vi.mocked(publicApi.getPublicIncident).mockResolvedValue({ ...fixture, ...incident });
    const Page = Route.options.component as ComponentType;
    render(<Page />);
    await screen.findByText(fixture.title);
    expect(publicApi.getPublicIncident).toHaveBeenCalledWith('synthetic-report');
}

function screeningTimestamp() {
    return screen.getByText('AI sàng lọc', { exact: true }).nextElementSibling?.textContent;
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('public incident screening route', () => {
    it.each(['closed', 'resolved'] as const)('does not display a queued screening for a legacy %s report', async (status) => {
        await show({ status });
        expect(screen.queryByRole('heading', { name: pendingHeading })).toBeNull();
        expect(screen.queryByText(queueCopy)).toBeNull();
        expect(screen.getByRole('heading', { name: /Không có dữ liệu sàng lọc/ })).toBeTruthy();
        expect(screeningTimestamp()).toBe('Không có dữ liệu');
    });

    it('preserves the pending display for an active unverified report', async () => {
        await show({ status: 'reported' });
        expect(screen.getByRole('heading', { name: pendingHeading })).toBeTruthy();
        expect(screen.getByText(queueCopy)).toBeTruthy();
        expect(screeningTimestamp()).toBe('—');
    });

    it('shows the actual recorded screening result and timestamp for a closed report', async () => {
        await show({ status: 'closed', ai_verification_status: 'suggested_approve', ai_triaged_at: stamp,
            ai_verification_reason: 'Recorded screening note' });
        expect(screen.getByRole('heading', { name: /Đề xuất Duyệt/ })).toBeTruthy();
        expect(screen.getByText('Recorded screening note')).toBeTruthy();
        expect(screeningTimestamp()).toBe(new Date(stamp).toLocaleString('vi-VN'));
        expect(screen.queryByText(queueCopy)).toBeNull();
    });
});
