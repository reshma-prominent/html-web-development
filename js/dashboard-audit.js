function showDashboard(data) {
    setText('total-checks', data.storedTotals.checks);
    setText('total-pending', data.storedTotals.pendingReview);
    setText('total-fines', data.storedTotals.approvedFines);
    setText('result-valid', data.insuranceResults.valid);
    setText('result-expired', data.insuranceResults.expired);
    setText('result-missing', data.insuranceResults.noMatchingRecord);
    setText('result-unavailable', data.insuranceResults.unableToVerify);

    document.getElementById('presentation-snapshot').hidden = !data.presentationSnapshot;
    if (data.presentationSnapshot) {
        setText('snapshot-label', data.presentationSnapshot.label);
        setText('snapshot-date', data.presentationSnapshot.date);
        setText('snapshot-checks', data.presentationSnapshot.checks);
        setText('snapshot-pending', data.presentationSnapshot.pendingReview);
        setText('snapshot-fines', data.presentationSnapshot.approvedFines);
    }
    document.getElementById('dashboard-details').hidden = false;
}

function showAuditHistory(records) {
    document.getElementById('audit-table-body').replaceChildren();
    for (const record of records) {
        addTableRow('audit-table-body', [
            formatDateTime(record.occurredAt), record.reference,
            record.actor, record.event, record.outcome
        ]);
    }
    if (records.length === 0) {
        showEmptyTable('audit-table-body', 5);
    }
}

async function loadAuditHistory() {
    try {
        const data = await requestApi('/api/audit');
        showAuditHistory(data.records);
        document.getElementById('audit-loading').hidden = true;
    } catch (error) {
        setText('audit-loading', 'Audit history could not be loaded. Reload to try again.');
        showError(error);
    }
}

async function loadDashboard() {
    showMessage('Loading stored dashboard totals...');
    try {
        await loadOfficer();
        const data = await requestApi('/api/dashboard');
        showDashboard(data);
        showMessage('Operational totals come from stored records; presentation figures are labelled separately.');
        await loadAuditHistory();
    } catch (error) {
        showError(error);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    loadDashboard();
}
