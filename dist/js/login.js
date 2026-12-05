async function signInOfficer(event) {
    // Stop the normal form navigation so JavaScript can send the login request.
    event.preventDefault();

    const officerId = document.getElementById('officer-id').value.trim();
    const password = document.getElementById('password').value;
    const button = document.getElementById('login-button');
    button.disabled = true;
    showMessage('Signing in...');

    try {
        const credentials = { officerId: officerId, password: password };
        await requestApi('/api/auth/login', 'POST', credentials);
        document.getElementById('login-form').reset();
        location.assign('vehicle-identification.html');
    } catch (error) {
        showError(error);
    } finally {
        button.disabled = false;
    }
}

function setupLoginPage() {
    const form = document.getElementById('login-form');
    form.addEventListener('submit', signInOfficer);
}

if (!window.SMARTTAG_FILE_MODE) {
    setupLoginPage();
}
