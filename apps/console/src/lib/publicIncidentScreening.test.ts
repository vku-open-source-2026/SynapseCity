// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, expect, it } from 'vitest';
import { resolvePublicScreening } from './publicIncidentScreening';

describe('public incident screening presentation', () => {
    it.each(['closed', 'resolved', 'rejected', 'cancelled', 'merged', 'verified'])(
        'does not infer pending screening from a %s record without a result',
        (status) => {
            expect(resolvePublicScreening(status, undefined, status)).toBe('unavailable');
            expect(resolvePublicScreening(status, 'pending', 'unverified')).toBe('unavailable');
        },
    );

    it.each(['reported', 'open'])('still shows pending screening for %s intake', (status) => {
        expect(resolvePublicScreening(status, undefined, 'unverified')).toBe('pending');
        expect(resolvePublicScreening(status, 'pending', 'unverified')).toBe('pending');
        expect(resolvePublicScreening(status, 'to_be_verified', 'unverified')).toBe('pending');
    });

    it.each(['acknowledged', 'assigned', 'investigating'])(
        'does not imply queued screening when %s has no result',
        (status) => {
            expect(resolvePublicScreening(status, undefined, status)).toBe('unavailable');
        },
    );

    it.each(['suggested_approve', 'suggested_reject', 'verified', 'rejected'])(
        'preserves the recorded %s result for active and terminal incidents',
        (aiStatus) => {
            expect(resolvePublicScreening('reported', aiStatus, 'unverified')).toBe(aiStatus);
            expect(resolvePublicScreening('closed', aiStatus, 'closed')).toBe(aiStatus);
        },
    );

    it('does not treat a failed result or an unknown value as queued screening', () => {
        expect(resolvePublicScreening('reported', 'failed', 'unverified')).toBe('unavailable');
        expect(resolvePublicScreening('reported', 'unknown', 'unverified')).toBe('unavailable');
        expect(resolvePublicScreening('reported', undefined, 'rejected')).toBe('unavailable');
    });
});
