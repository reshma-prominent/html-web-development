import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { demoData } from '../server/data.js';

// A small DOM double keeps these browser-function tests dependency-free.
function element() {
    return {
        value: '', textContent: '', hidden: false, disabled: false, selectedIndex: 0,
        children: [], events: {},
        addEventListener(name, callback) { this.events[name] = callback; },
        appendChild(child) { this.children.push(child); },
        replaceChildren() { this.children = []; },
        reset() { this.wasReset = true; }
    };
}

async function browserPage(page, respond) {
    const root = new URL('../', import.meta.url);
    const html = await readFile(new URL(page, root), 'utf8');
    const elements = new Map();
    for (const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
        assert.equal(elements.has(match[1]), false, 'Duplicate ID: ' + match[1]);
        const node = element();
        node.hidden = /\bhidden\b/.test(match[0]);
        elements.set(match[1], node);
    }
    const requests = [];
    const location = {
        protocol: 'http:', search: '',
        replace(value) { this.redirected = value; },
        assign(value) { this.redirected = value; }
    };
    const context = createContext({
        window: {}, location, URL, URLSearchParams, AbortSignal,
        document: {
            getElementById(id) { return elements.get(id) || null; },
            createElement() { return element(); }
        },
        async fetch(url, options) {
            requests.push({ url, options });
            return respond(url, options);
        }
    });
    const scripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)];
    for (const script of scripts) {
        runInContext(await readFile(new URL(script[1], root), 'utf8'), context, { filename: script[1] });
    }
    // Let chained async startup functions finish, without timers or network calls.
    for (let index = 0; index < 30; index++) await Promise.resolve();
    return { elements, requests, location, context };
}

function response(data, status = 200) {
    return { ok: status < 400, status, json: async () => data };
}

const officer = { officerId: 'DEMO-07', displayName: 'Demo officer', role: 'officer' };
const fixtures = demoData(officer.officerId);
const submit = { preventDefault() {} };

test('login HTML calls the named handler, keeps rejected credentials on the page and posts securely', async () => {
    let accept = false;
    const page = await browserPage('index.html', () => accept
        ? response({ officer }) : response({ error: 'Invalid officer ID or password.' }, 401));
    const get = (id) => page.elements.get(id);
    get('officer-id').value = ' DEMO-07 ';
    get('password').value = 'Temporary test password';
    const signIn = get('login-form').events.submit;
    assert.equal(signIn.name, 'signInOfficer');

    await signIn(submit);
    assert.match(get('page-message').textContent, /Invalid officer/);
    assert.equal(get('login-button').disabled, false);
    assert.equal(page.location.redirected, undefined);

    accept = true;
    await signIn(submit);
    const request = page.requests.at(-1);
    assert.equal(request.url, '/api/auth/login');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.credentials, 'same-origin');
    assert.equal(request.options.headers['X-SmartTag-Request'], '1');
    assert.equal(request.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(request.options.body), {
        officerId: 'DEMO-07', password: 'Temporary test password'
    });
    assert.equal(get('login-form').wasReset, true);
    assert.equal(page.location.redirected, 'vehicle-identification.html');
});

test('login explains empty, non-JSON and invalid API responses without signing in', async () => {
    for (const [body, status] of [
        ['', 200], ['', 405], ['<html>Not found</html>', 404],
        ['{"officer":', 502], ['null', 200], ['"OK"', 200], ['[]', 200]
    ]) {
        const page = await browserPage('index.html', () => new Response(body, { status }));
        const get = (id) => page.elements.get(id);
        get('officer-id').value = 'DEMO-07';
        get('password').value = 'Temporary test password';

        await get('login-form').events.submit(submit);

        assert.match(get('page-message').textContent, /SmartTag API returned an empty or invalid response/);
        assert.match(get('page-message').textContent, /npm start.*http:\/\/127\.0\.0\.1:3000/);
        assert.equal(get('login-button').disabled, false);
        assert.equal(get('login-form').wasReset, undefined);
        assert.equal(page.location.redirected, undefined);
    }
});

test('login preserves response-body timeout errors', async () => {
    const page = await browserPage('index.html', () => ({
        ok: true, status: 200,
        async json() { throw new DOMException('Timed out', 'TimeoutError'); }
    }));
    await page.elements.get('login-form').events.submit(submit);
    assert.equal(page.elements.get('page-message').textContent, 'The server did not respond. Please try again.');
    assert.equal(page.elements.get('login-button').disabled, false);
    assert.equal(page.location.redirected, undefined);
});

test('vehicle form normalizes searches, updates real HTML placeholders and hides stale results on errors', async () => {
    let missing = false;
    const page = await browserPage('vehicle-identification.html', (url) => {
        if (url === '/api/auth/me') return response({ officer });
        if (missing) return response({ error: 'No matching demo vehicle was found.' }, 404);
        return response({
            vehicle: { ...fixtures.vehicles[0], ownerName: '<img src=x onerror=alert(1)>' },
            passage: fixtures.passages[0]
        });
    });
    const get = (id) => page.elements.get(id);
    assert.equal(get('vehicle-details').hidden, false);
    assert.equal(get('vehicle-registration').textContent, 'SAMPLE-A');
    assert.equal(get('vehicle-owner').textContent, '<img src=x onerror=alert(1)>');
    assert.equal(get('insurance-link').href, 'insurance-verification.html?fastagId=DEMO-TAG-102');
    const find = get('vehicle-form').events.submit;
    assert.equal(find.name, 'findVehicle');
    get('fastag-id').value = ' demo-tag-102 ';
    await find(submit);
    assert.equal(page.requests.at(-1).url, '/api/vehicles?fastagId=DEMO-TAG-102');

    missing = true;
    await find(submit);
    assert.equal(get('vehicle-details').hidden, true);
    assert.equal(get('find-vehicle-button').disabled, false);
    assert.match(get('page-message').textContent, /No matching/);
});

test('case and fine selectors show the selected record, and empty lists do not leave old details', async () => {
    for (const [pageName, collection, prefix] of [
        ['case-management.html', 'cases', 'case'],
        ['fine-management.html', 'fines', 'fine']
    ]) {
        const records = fixtures[collection];
        const page = await browserPage(pageName, (url) => response(
            url === '/api/auth/me' ? { officer } : { records }
        ));
        const get = (id) => page.elements.get(id);
        assert.equal(get(prefix + '-table-body').children.length, records.length);
        assert.equal(get(prefix + '-detail-card').hidden, false);
        const select = get(prefix + '-select');
        select.selectedIndex = records.length - 1;
        select.events.change();
        assert.equal(get(prefix + '-reference').textContent, records.at(-1)[prefix + 'Id']);
        assert.equal(get(prefix + '-status').textContent, records.at(-1).status);

        runInContext(prefix + 'Records = []; show' + (prefix === 'case' ? 'Cases' : 'Fines') + '();', page.context);
        assert.equal(get(prefix + '-detail-card').hidden, true);
        assert.equal(get(prefix + '-table-body').children[0].children[0].textContent, 'No records available.');
    }
});

test('insurance, notifications and dashboard pages load their scripts and preserve safe demo outcomes', async () => {
    const insurance = await browserPage('insurance-verification.html', (url) => response(
        url === '/api/auth/me' ? { officer } : {
            vehicle: fixtures.vehicles[1], passage: fixtures.passages[1],
            policy: null, check: fixtures.insuranceChecks[1], outcome: 'No Matching Record'
        }
    ));
    assert.equal(insurance.elements.get('insurance-details').hidden, false);
    assert.match(insurance.elements.get('insurance-advice').textContent, /does not establish a violation/);
    assert.equal(insurance.elements.get('coverage-end').textContent, 'No matching policy');

    const notices = await browserPage('notifications.html', (url) => response(
        url === '/api/auth/me' ? { officer } : { records: fixtures.notifications }
    ));
    assert.equal(notices.elements.get('notification-table-body').children.length, 4);
    assert.match(notices.elements.get('notification-retries').children[0].textContent, /timeout/);

    const dashboard = await browserPage('dashboard-audit.html', (url) => {
        if (url === '/api/auth/me') return response({ officer });
        if (url === '/api/audit') return response({ records: fixtures.auditLogs });
        return response({
            storedTotals: { checks: 5, pendingReview: 1, approvedFines: 1 },
            insuranceResults: { valid: 1, expired: 2, noMatchingRecord: 1, unableToVerify: 1 },
            presentationSnapshot: fixtures.dashboardSnapshots[0]
        });
    });
    assert.equal(dashboard.elements.get('total-checks').textContent, 5);
    assert.equal(dashboard.elements.get('snapshot-checks').textContent, 1240);
    assert.equal(dashboard.elements.get('audit-table-body').children.length, 6);
    assert.equal(dashboard.elements.get('audit-loading').hidden, true);
});

test('expired workspace sessions redirect without loading protected records; sign-out uses the API', async () => {
    const expired = await browserPage('vehicle-identification.html', () =>
        response({ error: 'Please sign in.' }, 401));
    assert.equal(expired.location.redirected, 'index.html');
    assert.deepEqual(expired.requests.map((request) => request.url), ['/api/auth/me']);
    assert.equal(expired.elements.get('vehicle-details').hidden, true);

    const active = await browserPage('case-management.html', (url) => response(
        url === '/api/auth/me' ? { officer } : url === '/api/cases' ? { records: [] } : { ok: true }
    ));
    await active.elements.get('sign-out-link').events.click(submit);
    assert.equal(active.requests.at(-1).url, '/api/auth/logout');
    assert.equal(active.requests.at(-1).options.method, 'POST');
    assert.equal(active.location.redirected, 'index.html');
});
