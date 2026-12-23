// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC

type ScreeningPresentation = 'suggested_approve' | 'suggested_reject' | 'verified' | 'rejected' | 'pending' | 'unavailable';

/** Display only: retain recorded screening results and do not infer an active queue from missing legacy data. */
export function resolvePublicScreening(status: string | undefined, aiStatus: string | undefined, stageKey: string): ScreeningPresentation {
    const current = String(status || '').toLowerCase();
    const ai = String(aiStatus || '').toLowerCase();
    if (ai === 'suggested_approve' || ai === 'suggested_reject' || ai === 'verified' || ai === 'rejected') {
        return ai;
    }
    const terminal = ['closed', 'resolved', 'verified', 'rejected', 'cancelled', 'merged'].includes(current);
    if (!terminal && stageKey === 'unverified' && ['', 'pending', 'to_be_verified'].includes(ai)) {
        return 'pending';
    }
    return 'unavailable';
}
