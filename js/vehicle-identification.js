async function findVehicle(event) {
    // On the first page load there is no submit event.
    if (event) event.preventDefault();

    const fastagId = document.getElementById('fastag-id').value.trim().toUpperCase();
    const button = document.getElementById('find-vehicle-button');
    button.disabled = true;
    document.getElementById('vehicle-details').hidden = true;
    showMessage('Looking up vehicle...');

    try {
        const data = await requestApi('/api/vehicles?fastagId=' + encodeURIComponent(fastagId));
        showVehicleDetails(data.vehicle, data.passage);
        showMessage('Vehicle loaded from MongoDB. Synthetic data only.');
    } catch (error) {
        showError(error);
    } finally {
        button.disabled = false;
    }
}

function showVehicleDetails(vehicle, passage) {
    setText('vehicle-registration', vehicle.registrationNumber);
    setText('vehicle-type', vehicle.vehicleType);
    setText('vehicle-owner', vehicle.ownerName);
    setText('vehicle-fastag', vehicle.fastagId);
    setText('vehicle-checkpoint', passage ? passage.checkpoint + ' / ' + passage.lane : null);
    setText('vehicle-passage', passage ? formatDateTime(passage.passedAt) : null);

    document.getElementById('insurance-link').href =
        'insurance-verification.html?fastagId=' + encodeURIComponent(vehicle.fastagId);
    document.getElementById('vehicle-details').hidden = false;
}

async function startVehiclePage() {
    try {
        await loadOfficer();
        document.getElementById('fastag-id').value = getSelectedFastag();
        document.getElementById('vehicle-form').addEventListener('submit', findVehicle);
        await findVehicle();
    } catch (error) {
        showError(error);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    startVehiclePage();
}
