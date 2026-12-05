function showNotifications(records) {
    document.getElementById('notification-table-body').replaceChildren();
    const retryList = document.getElementById('notification-retries');
    retryList.replaceChildren();

    for (const record of records) {
        addTableRow('notification-table-body', [
            record.recipient, record.event, record.reference,
            formatDateTime(record.attemptedAt), record.status
        ], 4);

        if (record.failure) {
            const item = document.createElement('li');
            item.textContent = record.recipient + ' / ' + record.reference + ': ' + record.failure;
            retryList.appendChild(item);
        }
    }

    if (records.length === 0) {
        showEmptyTable('notification-table-body', 5);
    }
    if (retryList.children.length === 0) {
        const item = document.createElement('li');
        item.textContent = 'No delivery failures recorded.';
        retryList.appendChild(item);
    }
}

async function loadNotifications() {
    showMessage('Loading notification records...');
    try {
        await loadOfficer();
        const data = await requestApi('/api/notifications');
        showNotifications(data.records);
        showMessage('Synthetic delivery history only. No SMS or app notification is sent.');
    } catch (error) {
        showError(error);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    loadNotifications();
}
