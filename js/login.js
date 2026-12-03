(() => {
    if (window.SMARTTAG_FILE_MODE) return;
    const form = document.querySelector('#login-form');
    const message = document.querySelector('#login-message');
    const button = form.querySelector('button');
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        button.disabled = true;
        message.textContent = 'Signing in...';
        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', 'X-SmartTag-Request': '1' },
                body: JSON.stringify({
                    officerId: form.elements.officerId.value.trim(),
                    password: form.elements.password.value
                }),
                signal: AbortSignal.timeout(20000)
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Sign-in failed.');
            form.reset();
            location.assign('vehicle-identification.html');
        } catch (error) {
            message.textContent = error.name === 'TimeoutError'
                ? 'The server did not respond. Please try again.'
                : error.message === 'Failed to fetch' ? 'Cannot reach the SmartTag server.' : error.message;
        } finally {
            button.disabled = false;
        }
    });
})();
