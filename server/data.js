const source = 'smarttag-presentation-v1';
const at = (time) => new Date(`2026-11-29T${time}:00+05:30`);

export const collectionKeys = {
    officers: 'officerId',
    vehicles: 'vehicleId',
    passages: 'passageId',
    insurancePolicies: 'policyId',
    insuranceChecks: 'checkId',
    cases: 'caseId',
    fines: 'fineId',
    notifications: 'notificationId',
    auditLogs: 'eventId',
    dashboardSnapshots: 'snapshotId'
};

export function demoData(officerId) {
    const vehicles = ['A', 'B', 'C', 'D', 'E'].map((letter, index) => ({
        vehicleId: `VEH-${letter}`,
        registrationNumber: `SAMPLE-${letter}`,
        fastagId: `DEMO-TAG-${102 + index}`,
        vehicleType: 'Passenger car',
        ownerName: `Demo owner ${letter}`,
        ownerIdentityVerified: letter !== 'B'
    }));
    const passages = vehicles.map((vehicle, index) => ({
        passageId: `PASS-${index + 1}`,
        vehicleId: vehicle.vehicleId,
        checkpoint: 'NH-48',
        lane: 'Lane 02',
        passedAt: at(`09:${41 + index}`),
        capturedBy: officerId
    }));
    const insurancePolicies = [
        { policyId: 'POL-A', vehicleId: 'VEH-A', validFrom: new Date('2025-11-29T00:00:00+05:30'), validUntil: new Date('2026-11-29T00:00:00+05:30') },
        { policyId: 'POL-C', vehicleId: 'VEH-C', validFrom: new Date('2026-01-01T00:00:00+05:30'), validUntil: new Date('2027-01-01T00:00:00+05:30') },
        { policyId: 'POL-D', vehicleId: 'VEH-D', validFrom: new Date('2025-11-29T00:00:00+05:30'), validUntil: new Date('2026-11-29T00:00:00+05:30') }
    ].map((policy) => ({ ...policy, recordSource: 'Mock insurance service' }));
    const outcomes = ['Expired', 'No Matching Record', 'Valid', 'Expired', 'Unable to Verify'];
    const insuranceChecks = passages.map((passage, index) => ({
        checkId: `CHECK-${index + 1}`,
        vehicleId: passage.vehicleId,
        passageId: passage.passageId,
        policyId: insurancePolicies.find((policy) => policy.vehicleId === passage.vehicleId)?.policyId || null,
        outcome: outcomes[index],
        checkedAt: at(`09:${42 + index}`),
        recordSource: 'Mock insurance service',
        reason: index === 4 ? 'Synthetic service timeout; verification required. No violation assumed.' : null
    }));
    const cases = [
        { caseId: 'DEMO-001', vehicleId: 'VEH-A', passageId: 'PASS-1', checkId: 'CHECK-1', status: 'Approved', evidenceVerified: true, reason: 'Synthetic matched vehicle, owner and expired policy reviewed.', decidedAt: at('09:45') },
        { caseId: 'DEMO-002', vehicleId: 'VEH-B', passageId: 'PASS-2', checkId: 'CHECK-2', status: 'Needs verification', evidenceVerified: false, reason: 'No matching record is not proof of expired insurance.', decidedAt: null },
        { caseId: 'DEMO-003', vehicleId: 'VEH-C', passageId: 'PASS-3', checkId: 'CHECK-3', status: 'Dismissed', evidenceVerified: true, reason: 'Coverage valid at passage; no fine.', decidedAt: at('09:48') },
        { caseId: 'DEMO-004', vehicleId: 'VEH-D', passageId: 'PASS-4', checkId: 'CHECK-4', status: 'Pending review', evidenceVerified: false, reason: 'Awaiting authorized officer evidence review.', decidedAt: null }
    ].map((record) => ({
        ...record, assignedOfficerId: officerId, decidedBy: record.decidedAt ? officerId : null,
        createdAt: insuranceChecks.find((check) => check.checkId === record.checkId).checkedAt
    }));
    const fines = [{
        fineId: 'DEMO-E102',
        caseId: 'DEMO-001',
        vehicleId: 'VEH-A',
        registrationNumber: 'SAMPLE-A',
        liableParty: 'Verified demo owner A',
        violation: 'Verified expired insurance at passage',
        amount: null,
        amountDescription: 'From approved schedule; no amount invented',
        approvedBy: officerId,
        approvedAt: at('09:45'),
        issuedAt: at('09:46'),
        status: 'Demo: issued',
        paymentInstructions: 'Official channel only. No payment or automatic FASTag deduction is performed.'
    }];
    const notifications = [
        { notificationId: 'NOTICE-1', recipient: 'Demo owner A', event: 'Expiry alert', status: 'Demo: delivered', attemptedAt: at('09:43'), reference: 'DEMO-001' },
        { notificationId: 'NOTICE-2', recipient: `Officer ${officerId}`, event: 'Expiry alert', status: 'Demo: delivered', attemptedAt: at('09:43'), reference: 'DEMO-001' },
        { notificationId: 'NOTICE-3', recipient: 'Demo owner A', event: 'Fine notice', status: 'Demo: delivered', attemptedAt: at('09:47'), reference: 'DEMO-E102' },
        { notificationId: 'NOTICE-4', recipient: `Officer ${officerId}`, event: 'Fine notice', status: 'Retry queued (demo only)', attemptedAt: at('09:47'), reference: 'DEMO-E102', failure: 'Synthetic delivery service timeout' }
    ].map((record) => ({ ...record, caseId: 'DEMO-001', channel: 'Mock SMS / app', attempts: 1, deliveryEnabled: false }));
    const auditLogs = [
        { eventId: 'AUDIT-1', occurredAt: at('09:41'), reference: 'DEMO-001', actor: 'Mock FASTag service', event: 'FASTag matched', outcome: 'DEMO-TAG-102 resolved to SAMPLE-A' },
        { eventId: 'AUDIT-2', occurredAt: at('09:42'), reference: 'DEMO-001', actor: 'Mock insurance service', event: 'Coverage checked at passage; case entered review', outcome: 'Expired / Pending review' },
        { eventId: 'AUDIT-3', occurredAt: at('09:43'), reference: 'DEMO-001', actor: 'Mock notification service', event: 'Owner and officer expiry alerts recorded', outcome: 'Demo: delivered' },
        { eventId: 'AUDIT-4', occurredAt: at('09:45'), reference: 'DEMO-001', actor: officerId, event: 'Evidence confirmed and case approved', outcome: 'Approved' },
        { eventId: 'AUDIT-5', occurredAt: at('09:46'), reference: 'DEMO-E102', actor: 'Mock enforcement service', event: 'Demo enforcement reference recorded', outcome: 'Demo: issued' },
        { eventId: 'AUDIT-6', occurredAt: at('09:47'), reference: 'DEMO-E102', actor: 'Mock notification service', event: 'Owner notice recorded; officer retry queued', outcome: 'Demo only; nothing sent' }
    ];
    const dashboardSnapshots = [{
        snapshotId: 'PRESENTATION-2026-11-29',
        label: 'Illustrative presentation snapshot, not calculated operational totals',
        checkpoint: 'NH-48',
        date: '2026-11-29',
        checks: 1240,
        pendingReview: 48,
        approvedFines: 12,
        insuranceResults: { valid: 1086, expired: 94, verifyOrRetry: 60 }
    }];
    return Object.fromEntries(Object.entries({ vehicles, passages, insurancePolicies, insuranceChecks, cases, fines, notifications, auditLogs, dashboardSnapshots })
        .map(([name, records]) => [name, records.map((record) => ({ ...record, isDemo: true, source }))]));
}

export function coverageAt(policy, passedAt) {
    if (!policy) return 'No Matching Record';
    if ([passedAt, policy.validFrom, policy.validUntil].some((value) =>
        !(value instanceof Date) && (typeof value !== 'string' || value.trim() === ''))) return 'Unable to Verify';
    const passage = new Date(passedAt).getTime();
    const start = new Date(policy.validFrom).getTime();
    const end = new Date(policy.validUntil).getTime();
    if (![passage, start, end].every(Number.isFinite) || start >= end || passage < start) return 'Unable to Verify';
    return passage < end ? 'Valid' : 'Expired';
}
