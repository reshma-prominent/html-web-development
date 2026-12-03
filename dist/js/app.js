(() => {
    if (window.SMARTTAG_FILE_MODE) return;
    const main = document.querySelector('#main-content');
    const heading = main.querySelector('header');
    const page = document.body.dataset.page;
    const notice = element('p', 'Loading database-backed demo records...', 'preview-notice');
    const content = element('div');
    const feedback = element('p', '', 'app-feedback');
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');
    main.replaceChildren(heading, notice, feedback, content);

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    }
    function link(text, href) {
        const node = element('a', text, 'text-link');
        node.href = href;
        return node;
    }
    function card(title) {
        const node = element('section', undefined, 'identification-card');
        node.append(element('h2', title));
        return node;
    }
    function grid(...nodes) {
        const node = element('div', undefined, 'identification-cards');
        node.append(...nodes);
        return node;
    }
    function details(values) {
        const node = element('dl', undefined, 'vehicle-details');
        for (const [label, value] of values) {
            const row = element('div');
            row.append(element('dt', label), element('dd', value ?? 'Not recorded'));
            node.append(row);
        }
        return node;
    }
    function table(headers, rows, caption) {
        const wrap = element('div', undefined, 'table-wrap');
        const node = element('table');
        node.append(element('caption', caption));
        const head = element('thead');
        const row = element('tr');
        for (const title of headers) {
            const cell = element('th', title);
            cell.scope = 'col';
            row.append(cell);
        }
        head.append(row);
        const body = element('tbody');
        for (const values of rows) {
            const entry = element('tr');
            for (const value of values) {
                const cell = element('td');
                if (value instanceof Node) cell.append(value);
                else cell.textContent = value ?? '-';
                entry.append(cell);
            }
            body.append(entry);
        }
        if (!rows.length) {
            const entry = element('tr');
            const cell = element('td', 'No records available.');
            cell.colSpan = headers.length;
            entry.append(cell);
            body.append(entry);
        }
        node.append(head, body);
        wrap.append(node);
        return wrap;
    }
    function status(text) {
        const lower = text.toLowerCase();
        const kind = /expired/.test(lower) ? 'danger'
            : /retry|pending/.test(lower) ? 'warning'
                : /valid|approved|delivered|dismissed|issued/.test(lower) ? 'success' : 'neutral';
        return element('span', text, `status status-${kind}`);
    }
    function date(value) {
        if (!value) return 'Not recorded';
        return new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
        }).format(new Date(value)) + ' IST';
    }
    async function api(url, options = {}) {
        const response = await fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(20000), ...options });
        if (response.status === 401) {
            location.replace('index.html');
            throw new Error('Please sign in.');
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Request failed.');
        return data;
    }
    function currentTag() {
        return new URLSearchParams(location.search).get('fastagId') || 'DEMO-TAG-102';
    }
    function vehicleDetails(vehicle, passage) {
        return details([
            ['Vehicle', vehicle.registrationNumber], ['Owner', vehicle.ownerName],
            ['FASTag identifier', vehicle.fastagId], ['Vehicle type', vehicle.vehicleType],
            ['Checkpoint / lane', passage ? `${passage.checkpoint} / ${passage.lane}` : null],
            ['Recorded passage', passage ? date(passage.passedAt) : null]
        ]);
    }

    async function identification() {
        const search = card('Identify a demo vehicle');
        const form = element('form', undefined, 'identification-fields');
        const label = element('label', 'FASTag identifier');
        label.htmlFor = 'fastag-id';
        const input = element('input');
        input.id = 'fastag-id';
        input.name = 'fastagId';
        input.required = true;
        input.maxLength = 64;
        input.pattern = '[A-Za-z0-9-]{3,64}';
        input.value = currentTag();
        const button = element('button', 'Find vehicle', 'sample-button');
        button.type = 'submit';
        form.append(label, input, button);
        search.append(form, element('p', 'Try DEMO-TAG-102 through DEMO-TAG-106. Checkpoint and time are the stored demo passage, not a new scan.', 'field-help'));
        const result = card('Database vehicle details');
        content.append(grid(search, result));
        async function find() {
            button.disabled = true;
            feedback.textContent = 'Looking up vehicle...';
            result.replaceChildren(element('h2', 'Database vehicle details'));
            try {
                const tag = input.value.trim().toUpperCase();
                const data = await api(`/api/vehicles?fastagId=${encodeURIComponent(tag)}`);
                result.append(vehicleDetails(data.vehicle, data.passage),
                    link('Check this vehicle\'s insurance', `insurance-verification.html?fastagId=${encodeURIComponent(tag)}`));
                feedback.textContent = 'Vehicle loaded from MongoDB. Synthetic data only.';
            } catch (error) {
                feedback.textContent = error.message;
            } finally {
                button.disabled = false;
            }
        }
        form.addEventListener('submit', (event) => { event.preventDefault(); void find(); });
        await find();
    }
    async function insurance() {
        const data = await api(`/api/insurance?fastagId=${encodeURIComponent(currentTag())}`);
        const vehicle = card('Matched demo vehicle');
        vehicle.append(vehicleDetails(data.vehicle, data.passage));
        const result = card('Insurance at recorded passage');
        result.append(status(data.outcome), details([
            ['Source', data.check?.recordSource || 'Mock records only'],
            ['Coverage starts', data.policy ? date(data.policy.validFrom) : 'No matching policy'],
            ['Coverage ends (exclusive)', data.policy ? date(data.policy.validUntil) : 'No matching policy'],
            ['Checked at', data.check ? date(data.check.checkedAt) : null]
        ]));
        const advice = {
            'Valid': 'Covered at passage. Do not issue an expired-insurance fine.',
            'Expired': 'Evidence review is required. Expiry alone does not approve or issue a fine.',
            'No Matching Record': 'Request verification. A missing record does not establish a violation.',
            'Unable to Verify': 'Retry or reconcile the record. A service failure does not establish a violation.'
        };
        result.append(element('p', advice[data.outcome], 'body-copy'), link('View stored review cases', 'case-management.html'));
        content.append(grid(vehicle, result));
    }
    async function cases() {
        const { records } = await api('/api/cases');
        const queue = card('Stored case queue');
        queue.append(table(['Case', 'Vehicle', 'Status', 'Officer'], records.map((record) => [
            record.caseId, record.vehicleId, status(record.status), record.assignedOfficerId
        ]), 'Current database state; DEMO-001 is approved, with its earlier pending state retained in audit history.'));
        content.append(queue);
        const stack = element('div', undefined, 'section-stack');
        for (const record of records) {
            const panel = card(record.caseId);
            panel.append(status(record.status), details([
                ['Vehicle', record.vehicleId], ['Evidence verified', record.evidenceVerified ? 'Yes (synthetic)' : 'Not yet'],
                ['Decision / review reason', record.reason], ['Assigned officer', record.assignedOfficerId],
                ['Decision by', record.decidedBy || 'Awaiting decision'], ['Decision time', date(record.decidedAt)]
            ]));
            stack.append(panel);
        }
        content.append(stack, element('p', 'Read-only seeded cases. This prototype does not submit enforcement decisions.', 'field-help'));
    }
    async function fines() {
        const { records } = await api('/api/fines');
        for (const record of records) {
            const panel = card(`Approved demo fine / ${record.fineId}`);
            panel.append(status(record.status), details([
                ['Case / vehicle', `${record.caseId} / ${record.registrationNumber}`],
                ['Liable party', record.liableParty], ['Violation', record.violation],
                ['Amount', record.amountDescription], ['Approved by', record.approvedBy],
                ['Approved at', date(record.approvedAt)], ['Demo issuance', date(record.issuedAt)],
                ['Payment', record.paymentInstructions]
            ]), link('View delivery records', 'notifications.html'));
            content.append(panel);
        }
        if (!records.length) content.append(element('p', 'No stored demo fines.'));
    }
    async function notifications() {
        const { records } = await api('/api/notifications');
        const panel = card('Stored delivery examples');
        panel.append(table(['Recipient', 'Event', 'Reference', 'Attempt', 'Status'], records.map((record) => [
            record.recipient, record.event, record.reference, date(record.attemptedAt), status(record.status)
        ]), 'Synthetic delivery records. No SMS or app notification is sent.'));
        content.append(panel);
        for (const record of records.filter((item) => item.failure)) {
            const retry = card('Demo retry record');
            retry.classList.add('section-stack');
            retry.append(details([
                ['Recipient', record.recipient], ['Reference', record.reference],
                ['Failure', record.failure], ['Next step', 'Retry the same notice only after a real delivery integration is approved.']
            ]), element('p', 'No background delivery worker runs, and no new fine is created.', 'field-help'));
            content.append(retry);
        }
    }
    async function dashboard() {
        const [data, audit] = await Promise.all([api('/api/dashboard'), api('/api/audit')]);
        const metrics = element('section', undefined, 'metrics-grid');
        for (const [label, value] of [
            ['Stored demo checks', data.storedTotals.checks],
            ['Pending review cases', data.storedTotals.pendingReview],
            ['Stored approved demo fines', data.storedTotals.approvedFines]
        ]) {
            const metric = element('div', undefined, 'metric-card');
            metric.append(element('p', label), element('strong', String(value), 'metric-value'));
            metrics.append(metric);
        }
        const results = card('Stored insurance results');
        results.append(details([
            ['Valid', data.insuranceResults.valid], ['Expired', data.insuranceResults.expired],
            ['No matching record', data.insuranceResults.noMatchingRecord], ['Unable to verify', data.insuranceResults.unableToVerify]
        ]));
        const snapshot = card('Original presentation snapshot');
        if (data.presentationSnapshot) {
            snapshot.append(element('p', data.presentationSnapshot.label, 'body-copy'), details([
                ['Date', data.presentationSnapshot.date], ['Checks', data.presentationSnapshot.checks],
                ['Pending review', data.presentationSnapshot.pendingReview], ['Approved fines', data.presentationSnapshot.approvedFines]
            ]));
        }
        const history = card('Audit history');
        history.classList.add('section-stack');
        history.append(table(['Time', 'Reference', 'Actor', 'Event', 'Outcome'], audit.records.map((record) => [
            date(record.occurredAt), record.reference, record.actor, record.event, record.outcome
        ]), 'Synthetic workflow history plus actual sign-in/sign-out events for demo officers.'));
        content.append(metrics, grid(results, snapshot), history);
    }
    async function init() {
        try {
            const { officer } = await api('/api/auth/me');
            notice.textContent = `MongoDB demo workspace / ${officer.officerId}. Synthetic records only. No live insurance checks, fine issuance, payments or notification delivery.`;
            document.querySelector('.sidebar-description').textContent = 'Connected to MongoDB Atlas through the SmartTag backend.';
            const logout = document.querySelector('.identification-navigation a[href="index.html"]');
            logout.textContent = 'Sign out';
            logout.addEventListener('click', async (event) => {
                event.preventDefault();
                try {
                    await api('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-SmartTag-Request': '1' }, body: '{}' });
                    location.replace('index.html');
                } catch (error) { feedback.textContent = error.message; }
            });
            await ({ identification, insurance, cases, fines, notifications, dashboard })[page]();
        } catch (error) {
            feedback.textContent = error.name === 'TimeoutError' ? 'The server did not respond. Reload to try again.' : error.message;
        }
    }
    void init();
})();
