// Shared by the pages. Database credentials and password checking stay on the server.
async function requestApi(url, method = 'GET', data = null) {
    const options = {
        method: method,
        credentials: 'same-origin',
        signal: AbortSignal.timeout(20000)
    };

    if (method === 'POST') {
        options.headers = {
            'Content-Type': 'application/json',
            'X-SmartTag-Request': '1'
        };
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);

    // A failed login shows its error; an expired workspace session returns to login.
    if (response.status === 401 && !document.getElementById('login-form')) {
        location.replace('index.html');
        throw new Error('Please sign in.');
    }

    let result;
    try {
        result = await response.json();
    } catch (error) {
        if (error.name !== 'SyntaxError') throw error;
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
        throw new Error('The SmartTag API returned an empty or invalid response. For local use, run npm start and open http://127.0.0.1:3000 (not Live Server). For hosting, check the /api proxy to the backend.');
    }
    if (!response.ok) {
        throw new Error(result.error || 'The request failed.');
    }
    return result;
}

async function loadOfficer() {
    const data = await requestApi('/api/auth/me');
    setText('workspace-notice', 'MongoDB demo workspace / ' + data.officer.officerId +
        '. Synthetic records only. No live insurance checks, fine issuance, payments or notification delivery.');
}

async function signOutOfficer(event) {
    event.preventDefault();
    try {
        await requestApi('/api/auth/logout', 'POST', {});
        location.replace('index.html');
    } catch (error) {
        showError(error);
    }
}

function showMessage(message) {
    document.getElementById('page-message').textContent = message;
}

function showError(error) {
    if (error.name === 'TimeoutError') {
        showMessage('The server did not respond. Please try again.');
    } else if (error.message === 'Failed to fetch') {
        showMessage('Cannot reach the SmartTag server.');
    } else {
        showMessage(error.message);
    }
}

function setText(elementId, value) {
    if (value === null || value === undefined || value === '') {
        value = 'Not recorded';
    }
    document.getElementById(elementId).textContent = value;
}

function formatDateTime(value) {
    if (!value) return 'Not recorded';
    return new Date(value).toLocaleString('en-IN', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
    }) + ' IST';
}

function getSelectedFastag() {
    const parameters = new URLSearchParams(location.search);
    return parameters.get('fastagId') || 'DEMO-TAG-102';
}

function setStatusBadge(element, status) {
    const text = status.toLowerCase();
    let colour = 'neutral';
    if (text.includes('expired')) {
        colour = 'danger';
    } else if (text.includes('retry') || text.includes('pending')) {
        colour = 'warning';
    } else if (text.includes('valid') || text.includes('approved') ||
        text.includes('delivered') || text.includes('dismissed') || text.includes('issued')) {
        colour = 'success';
    }
    element.textContent = status;
    element.className = 'status status-' + colour;
}

// Only table rows are created in JavaScript; the table and headings stay in HTML.
function addTableRow(tableBodyId, values, statusColumn = -1) {
    const row = document.createElement('tr');
    for (let index = 0; index < values.length; index++) {
        const cell = document.createElement('td');
        if (index === statusColumn) {
            const badge = document.createElement('span');
            setStatusBadge(badge, values[index] || 'Not recorded');
            cell.appendChild(badge);
        } else {
            cell.textContent = values[index] ?? 'Not recorded';
        }
        row.appendChild(cell);
    }
    document.getElementById(tableBodyId).appendChild(row);
}

function showEmptyTable(tableBodyId, columns) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = columns;
    cell.textContent = 'No records available.';
    row.appendChild(cell);
    document.getElementById(tableBodyId).appendChild(row);
}

function setupSharedEvents() {
    const signOutLink = document.getElementById('sign-out-link');
    if (signOutLink) {
        signOutLink.addEventListener('click', signOutOfficer);
    }
}

if (!window.SMARTTAG_FILE_MODE) {
    setupSharedEvents();
}
