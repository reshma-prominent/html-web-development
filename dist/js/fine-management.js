let fineRecords = [];

function showSelectedFine() {
    const index = document.getElementById('fine-select').selectedIndex;
    const record = fineRecords[index];
    if (!record) return;

    setText('fine-reference', record.fineId);
    setStatusBadge(document.getElementById('fine-status'), record.status);
    setText('fine-case', record.caseId);
    setText('fine-vehicle', record.registrationNumber);
    setText('fine-liable-party', record.liableParty);
    setText('fine-violation', record.violation);
    setText('fine-amount', record.amountDescription);
    setText('fine-approved-by', record.approvedBy);
    setText('fine-approved-at', formatDateTime(record.approvedAt));
    setText('fine-issued-at', formatDateTime(record.issuedAt));
    setText('fine-payment', record.paymentInstructions);
}

function showFines() {
    const select = document.getElementById('fine-select');
    select.replaceChildren();
    document.getElementById('fine-table-body').replaceChildren();

    for (const record of fineRecords) {
        addTableRow('fine-table-body', [
            record.fineId, record.caseId, record.registrationNumber, record.status
        ], 3);
        const option = document.createElement('option');
        option.value = record.fineId;
        option.textContent = record.fineId;
        select.appendChild(option);
    }

    document.getElementById('fine-detail-card').hidden = fineRecords.length === 0;
    if (fineRecords.length === 0) {
        showEmptyTable('fine-table-body', 4);
    } else {
        select.selectedIndex = 0;
        showSelectedFine();
    }
}

async function loadFines() {
    showMessage('Loading stored fines...');
    try {
        await loadOfficer();
        const data = await requestApi('/api/fines');
        fineRecords = data.records;
        showFines();
        document.getElementById('fine-select').addEventListener('change', showSelectedFine);
        showMessage('Read-only approved demo records. No fine or payment is created.');
    } catch (error) {
        showError(error);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    loadFines();
}
