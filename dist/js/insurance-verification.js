function getInsuranceAdvice(outcome) {
    if (outcome === 'Valid') {
        return 'Covered at passage. Do not issue an expired-insurance fine.';
    } else if (outcome === 'Expired') {
        return 'Evidence review is required. Expiry alone does not approve or issue a fine.';
    } else if (outcome === 'No Matching Record') {
        return 'Request verification. A missing record does not establish a violation.';
    }
    return 'Retry or reconcile the record. A service failure does not establish a violation.';
}

function showInsuranceDetails(data) {
    setText('insurance-registration', data.vehicle.registrationNumber);
    setText('insurance-owner', data.vehicle.ownerName);
    setText('insurance-vehicle-type', data.vehicle.vehicleType);
    setText('insurance-fastag', data.vehicle.fastagId);
    setText('insurance-checkpoint', data.passage ? data.passage.checkpoint + ' / ' + data.passage.lane : null);
    setText('insurance-passage', data.passage ? formatDateTime(data.passage.passedAt) : null);
    setStatusBadge(document.getElementById('insurance-outcome'), data.outcome);
    setText('insurance-source', data.check ? data.check.recordSource : 'Mock records only');
    setText('coverage-start', data.policy ? formatDateTime(data.policy.validFrom) : 'No matching policy');
    setText('coverage-end', data.policy ? formatDateTime(data.policy.validUntil) : 'No matching policy');
    setText('insurance-checked-at', data.check ? formatDateTime(data.check.checkedAt) : null);
    setText('insurance-advice', getInsuranceAdvice(data.outcome));
    document.getElementById('insurance-details').hidden = false;
}

async function loadInsurance() {
    showMessage('Loading insurance records...');
    try {
        await loadOfficer();
        const fastagId = getSelectedFastag();
        const data = await requestApi('/api/insurance?fastagId=' + encodeURIComponent(fastagId));
        showInsuranceDetails(data);
        showMessage('Insurance loaded from MongoDB for the recorded passage.');
    } catch (error) {
        showError(error);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    loadInsurance();
}
