let caseRecords = [];

function showSelectedCase() {
    const index = document.getElementById('case-select').selectedIndex;
    const record = caseRecords[index];
    if (!record) return;

    setText('case-reference', record.caseId);
    setStatusBadge(document.getElementById('case-status'), record.status);
    setText('case-vehicle', record.vehicleId);
    setText('case-evidence', record.evidenceVerified ? 'Yes (synthetic)' : 'Not yet');
    setText('case-reason', record.reason);
    setText('case-officer', record.assignedOfficerId);
    setText('case-decided-by', record.decidedBy || 'Awaiting decision');
    setText('case-decided-at', formatDateTime(record.decidedAt));
}

function showCases() {
    const tableBody = document.getElementById('case-table-body');
    const select = document.getElementById('case-select');
    tableBody.replaceChildren();
    select.replaceChildren();

    for (const record of caseRecords) {
        addTableRow('case-table-body', [
            record.caseId, record.vehicleId, record.status, record.assignedOfficerId
        ], 2);
        const option = document.createElement('option');
        option.value = record.caseId;
        option.textContent = record.caseId;
        select.appendChild(option);
    }

    document.getElementById('case-detail-card').hidden = caseRecords.length === 0;
    if (caseRecords.length === 0) {
        showEmptyTable('case-table-body', 4);
    } else {
        select.selectedIndex = 0;
        showSelectedCase();
    }
}

async function loadCases() {
    showMessage('Loading stored cases...');
    try {
        await loadOfficer();
        const data = await requestApi('/api/cases');
        caseRecords = data.records;
        showCases();
        document.getElementById('case-select').addEventListener('change', showSelectedCase);
        showMessage('Current database cases. This page does not save officer decisions.');
    } catch (error) {
        showError(error);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    loadCases();
}
